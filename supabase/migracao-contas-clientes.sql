-- Rode isto SOMENTE se você já tinha rodado o schema.sql antes
-- da conta do cliente existir. Liga as reservas à conta de quem
-- agendou logado e libera cada cliente ver só as próprias.
alter table public.bookings
  add column if not exists customer_user_id uuid
  references auth.users (id) on delete set null;

drop policy if exists "cliente ve as proprias reservas" on public.bookings;
create policy "cliente ve as proprias reservas"
  on public.bookings for select
  to authenticated
  using (customer_user_id = auth.uid());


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
  p_customer_phone text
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
    customer_user_id, customer_name, customer_phone
  ) values (
    p_professional_id, p_professional_name, p_service_id, p_service_name,
    p_price, p_duration_minutes, p_booking_date, p_start_time,
    auth.uid(), trim(p_customer_name),
    regexp_replace(p_customer_phone, '\D', '', 'g')
  )
  returning id into v_id;

  return v_id;
end;
$$;

