// Lembrete automático da véspera: todo dia, e-mail para quem tem
// horário amanhã. Mesmos secrets da função lembrete-retorno.
// Agende com o mesmo padrão do agendar-lembrete.sql, trocando a
// URL para /functions/v1/lembrete-horario (sugestão: 21h UTC = 18h BH).
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return new Response('não autorizado', { status: 401 });
  }
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const { data: reservas, error } = await supabase.from('bookings')
    .select('id,customer_name,customer_email,service_name,start_time,professional_name')
    .eq('booking_date', amanha).eq('status', 'confirmed')
    .not('customer_email', 'is', null);
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  let enviados = 0;
  for (const r of reservas ?? []) {
    const { data: ja } = await supabase.from('lembretes_horario')
      .select('booking_id').eq('booking_id', r.id).maybeSingle();
    if (ja) continue;
    const nome = String(r.customer_name || '').split(' ')[0];
    const hora = String(r.start_time).slice(0, 5);
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: Deno.env.get('EMAIL_REMETENTE'),
        to: r.customer_email,
        subject: `Lembrete: seu horário amanhã às ${hora}`,
        html: `<p>Olá, ${nome}!</p>
          <p>Passando para lembrar do seu horário amanhã na Barbearia Novo Estilo:
          <strong>${r.service_name}</strong> com ${r.professional_name} às <strong>${hora}</strong>.</p>
          <p>Te esperamos! Se precisar remarcar, responda este e-mail ou chame no WhatsApp.</p>`,
      }),
    });
    if (!resp.ok) continue;
    await supabase.from('lembretes_horario').insert({ booking_id: r.id });
    enviados++;
  }
  return Response.json({ horariosAmanha: reservas?.length ?? 0, emailsEnviados: enviados });
});
