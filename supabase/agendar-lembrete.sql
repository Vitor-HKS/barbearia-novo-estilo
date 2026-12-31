-- Agendamento diário do e-mail de retorno (rode uma vez no SQL Editor,
-- depois de publicar a função lembrete-retorno e cadastrar os secrets).
-- Troque SEU-PROJETO e SEU-CRON-SECRET pelos valores reais.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'lembrete-retorno-diario',
  '0 13 * * *', -- 13h UTC = 10h em Belo Horizonte
  $$
  select net.http_post(
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/lembrete-retorno',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'SEU-CRON-SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
