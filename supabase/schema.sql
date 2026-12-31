-- =========================================================
-- Barbearia Novo Estilo — banco de agendamentos (Supabase)
-- Rode este arquivo inteiro no SQL Editor do Supabase.
--
-- Segurança:
-- * Cliente (anon) NÃO lê as tabelas. Ele só chama 3 funções:
--   ver horários ocupados (sem dados pessoais), criar reserva
--   e cancelar a própria reserva informando o telefone.
-- * Só usuários logados que estiverem na tabela "admins"
--   enxergam nome/telefone dos clientes e gerenciam a agenda.
-- * Cliente com conta (login no site) só enxerga as próprias
--   reservas; a reserva feita logado fica ligada à conta dele.
-- * O conflito de horário é garantido pelo banco: dois clientes
--   não conseguem reservar o mesmo barbeiro em horários que se
--   cruzam, nem que tentem no mesmo segundo.
-- =========================================================

create extension if not exists btree_gist;

-- ---------- tabelas ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  professional_id text not null,
  professional_name text not null,
  service_id text not null,
  service_name text not null,
  price numeric(10,2) not null check (price >= 0),
  duration_minutes int not null check (duration_minutes between 5 and 480),
  booking_date date not null,
  start_time time not null,
  end_time time generated always as
    (start_time + make_interval(mins => duration_minutes)) stored,
  customer_user_id uuid references auth.users (id) on delete set null,
  customer_email text,
  customer_name text not null check (char_length(trim(customer_name)) >= 2),
  customer_phone text not null check (customer_phone ~ '^[0-9]{10,11}$'),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  -- Nenhuma reserva confirmada/concluída pode cruzar com outra
  -- do mesmo barbeiro no mesmo dia.
  constraint bookings_sem_conflito exclude using gist (
    professional_id with =,
    booking_date with =,
    int4range(
      extract(epoch from start_time)::int / 60,
      extract(epoch from start_time)::int / 60 + duration_minutes
    ) with &&
  ) where (status <> 'cancelled')
);

create table if not exists public.blocked_times (
  id uuid primary key default gen_random_uuid(),
  professional_id text not null,
  block_date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  reason text,
  created_at timestamptz not null default now(),
  constraint blocked_sem_conflito exclude using gist (
    professional_id with =,
    block_date with =,
    int4range(
      extract(epoch from start_time)::int / 60,
      extract(epoch from end_time)::int / 60
    ) with &&
  )
);

-- Reserva não pode cair dentro de um bloqueio, e bloqueio não
-- pode cobrir uma reserva existente.
create or replace function public.checar_bloqueio()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'bookings' then
    if new.status <> 'cancelled' and exists (
      select 1 from public.blocked_times b
      where b.professional_id = new.professional_id
        and b.block_date = new.booking_date
        and new.start_time < b.end_time
        and b.start_time < new.start_time + make_interval(mins => new.duration_minutes)
    ) then
      raise exception 'HORARIO_OCUPADO';
    end if;
  else
    if exists (
      select 1 from public.bookings k
      where k.professional_id = new.professional_id
        and k.booking_date = new.block_date
        and k.status <> 'cancelled'
        and new.start_time < k.end_time
        and k.start_time < new.end_time
    ) then
      raise exception 'HORARIO_OCUPADO';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_checar_bloqueio on public.bookings;
create trigger bookings_checar_bloqueio
  before insert or update on public.bookings
  for each row execute function public.checar_bloqueio();

drop trigger if exists blocked_checar_reserva on public.blocked_times;
create trigger blocked_checar_reserva
  before insert or update on public.blocked_times
  for each row execute function public.checar_bloqueio();

-- ---------- quem é admin ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- RLS ----------
alter table public.admins enable row level security;
alter table public.bookings enable row level security;
alter table public.blocked_times enable row level security;

drop policy if exists "admin ve a propria linha" on public.admins;
create policy "admin ve a propria linha"
  on public.admins for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "admin gerencia reservas" on public.bookings;
create policy "admin gerencia reservas"
  on public.bookings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "cliente ve as proprias reservas" on public.bookings;
create policy "cliente ve as proprias reservas"
  on public.bookings for select
  to authenticated
  using (customer_user_id = auth.uid());

drop policy if exists "admin gerencia bloqueios" on public.blocked_times;
create policy "admin gerencia bloqueios"
  on public.blocked_times for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Sem políticas para "anon": cliente não lê nem escreve direto
-- nas tabelas, só pelas funções abaixo.

-- ---------- funções públicas (cliente) ----------
-- Horários ocupados, sem nenhum dado pessoal.
create or replace function public.get_unavailable(
  p_professional_id text,
  p_from date,
  p_to date
)
returns table (booking_date date, start_time time, end_time time)
language sql
stable
security definer
set search_path = public
as $$
  select b.booking_date, b.start_time, b.end_time
  from public.bookings b
  where b.professional_id = p_professional_id
    and b.booking_date between p_from and p_to
    and b.status <> 'cancelled'
  union all
  select t.block_date, t.start_time, t.end_time
  from public.blocked_times t
  where t.professional_id = p_professional_id
    and t.block_date between p_from and p_to;
$$;

-- Criar reserva conferindo o conflito na hora de gravar.
create or replace function public.create_booking(
  p_professional_id text,
  p_professional_name text,
  p_service_id text,
  p_service_name text,
  p_price numeric,
  p_duration_minutes int,
  p_booking_date date,
  p_start_time time,
  p_customer_name text,
  p_customer_phone text,
  p_deposit_amount numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_booking_date < v_hoje or p_booking_date > v_hoje + 60 then
    raise exception 'DATA_INVALIDA';
  end if;
  if p_duration_minutes < 5 or p_duration_minutes > 480 then
    raise exception 'DURACAO_INVALIDA';
  end if;

  -- Serializa criações do mesmo barbeiro para a conferência valer
  -- mesmo com dois clientes confirmando no mesmo instante.
  perform pg_advisory_xact_lock(hashtext('booking:' || p_professional_id));

  if exists (
    select 1 from public.bookings b
    where b.professional_id = p_professional_id
      and b.booking_date = p_booking_date
      and b.status <> 'cancelled'
      and p_start_time < b.end_time
      and b.start_time < p_start_time + make_interval(mins => p_duration_minutes)
  ) or exists (
    select 1 from public.blocked_times t
    where t.professional_id = p_professional_id
      and t.block_date = p_booking_date
      and p_start_time < t.end_time
      and t.start_time < p_start_time + make_interval(mins => p_duration_minutes)
  ) then
    raise exception 'HORARIO_OCUPADO';
  end if;

  insert into public.bookings (
    professional_id, professional_name, service_id, service_name,
    price, duration_minutes, booking_date, start_time,
    customer_user_id, customer_email, customer_birthdate, customer_name, customer_phone, deposit_amount
  ) values (
    p_professional_id, p_professional_name, p_service_id, p_service_name,
    p_price, p_duration_minutes, p_booking_date, p_start_time,
    auth.uid(),
    (select email from auth.users where id = auth.uid()),
    (select nullif(raw_user_meta_data->>'aniversario', '')::date
       from auth.users where id = auth.uid()),
    trim(p_customer_name),
    regexp_replace(p_customer_phone, '\D', '', 'g'),
    coalesce(p_deposit_amount, 0)
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Cancelar a própria reserva: precisa do id + telefone usado.
create or replace function public.cancel_booking(p_id uuid, p_phone text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.bookings
  set status = 'cancelled'
  where id = p_id
    and customer_phone = regexp_replace(p_phone, '\D', '', 'g')
    and status = 'confirmed';
  if not found then
    raise exception 'RESERVA_NAO_ENCONTRADA';
  end if;
end;
$$;

grant execute on function public.get_unavailable(text, date, date) to anon, authenticated;
grant execute on function public.create_booking(text, text, text, text, numeric, int, date, time, text, text, numeric) to anon, authenticated;
grant execute on function public.cancel_booking(uuid, text) to anon, authenticated;

-- =========================================================
-- DEPOIS DE RODAR ESTE ARQUIVO:
-- 1. Authentication > Users > Add user: crie o e-mail/senha
--    do barbeiro (marque "Auto Confirm User").
-- 2. Rode o comando abaixo trocando o e-mail, para liberar
--    esse usuário como admin:
--
--    insert into public.admins (user_id, email)
--    select id, email from auth.users
--    where email = 'barbeiro@exemplo.com';
--
-- 3. Contas de clientes: deixe "Allow new users to sign up" LIGADO
--    para o cliente criar conta no site. Se quiser, ligue também
--    "Confirm email" para ele confirmar o e-mail antes de entrar.
--    Quem não é admin nunca enxerga a agenda dos outros: as regras
--    acima só liberam as reservas da própria conta.
-- =========================================================


-- ------------------------------------------------------------
-- Lembrete de retorno ("estamos com saudades")
-- Guarda para quem o e-mail automático já foi enviado, para o
-- cliente não receber o mesmo aviso várias vezes.
-- ------------------------------------------------------------
create table if not exists public.lembretes_retorno (
  id bigint generated always as identity primary key,
  customer_phone text not null,
  customer_email text,
  ultima_visita date not null,
  enviado_em timestamptz not null default now(),
  unique (customer_phone, ultima_visita)
);
alter table public.lembretes_retorno enable row level security;
drop policy if exists "admin ve lembretes" on public.lembretes_retorno;
create policy "admin ve lembretes"
  on public.lembretes_retorno for select
  to authenticated
  using (public.is_admin());

-- ------------------------------------------------------------
-- Fase 2/3: lista de espera, vale-presente, sinal Pix,
-- aniversário e lembrete automático da véspera.
-- ------------------------------------------------------------
alter table public.bookings add column if not exists deposit_amount numeric(10,2) default 0;
alter table public.bookings add column if not exists customer_birthdate date;

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  professional_id text not null,
  service_name text not null,
  wanted_date date not null,
  customer_name text not null,
  customer_phone text not null,
  status text not null default 'waiting'
    check (status in ('waiting', 'notified', 'booked', 'expired')),
  created_at timestamptz not null default now()
);
alter table public.waitlist enable row level security;
drop policy if exists "admin gerencia lista de espera" on public.waitlist;
create policy "admin gerencia lista de espera"
  on public.waitlist for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.join_waitlist(
  p_professional_id text, p_service_name text, p_wanted_date date,
  p_customer_name text, p_customer_phone text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.waitlist (professional_id, service_name, wanted_date,
    customer_name, customer_phone)
  values (p_professional_id, p_service_name, p_wanted_date,
    trim(p_customer_name), regexp_replace(p_customer_phone, '\D', '', 'g'))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.join_waitlist(text,text,date,text,text) from public;
grant execute on function public.join_waitlist(text,text,date,text,text)
  to anon, authenticated;

create table if not exists public.gift_cards (
  code text primary key,
  amount numeric(10,2) not null check (amount > 0),
  status text not null default 'active'
    check (status in ('active', 'redeemed', 'cancelled')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);
alter table public.gift_cards enable row level security;
drop policy if exists "admin gerencia vales" on public.gift_cards;
create policy "admin gerencia vales"
  on public.gift_cards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table if not exists public.lembretes_horario (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  enviado_em timestamptz not null default now()
);
alter table public.lembretes_horario enable row level security;
drop policy if exists "admin ve lembretes de horario" on public.lembretes_horario;
create policy "admin ve lembretes de horario"
  on public.lembretes_horario for select to authenticated
  using (public.is_admin());
