// E-mail automático de retorno: "estamos com saudades, bora marcar um corte?"
//
// Como funciona:
// 1. Uma vez por dia, o agendador do Supabase (pg_cron) chama esta função.
// 2. Ela procura clientes cuja última visita foi há 30 dias ou mais,
//    que não têm horário futuro marcado e que têm e-mail na conta.
// 3. Envia o e-mail pelo Resend e registra em lembretes_retorno,
//    para ninguém receber o mesmo aviso de novo.
//
// Configuração (uma vez, no painel do Supabase):
// - Edge Functions > Secrets: RESEND_API_KEY, EMAIL_REMETENTE
//   (ex.: "Barbearia Novo Estilo <contato@seudominio.com.br>"),
//   SITE_URL (ex.: https://seudominio.com.br) e CRON_SECRET.
// - Publique esta função: supabase functions deploy lembrete-retorno
// - Agende a chamada diária com o SQL do arquivo agendar-lembrete.sql.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const DIAS_SEM_VIR = 30;

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return new Response('não autorizado', { status: 401 });
  }
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const hoje = new Date();
  const hojeISO = hoje.toISOString().slice(0, 10);
  const limite = new Date(hoje.getTime() - DIAS_SEM_VIR * 86400000)
    .toISOString().slice(0, 10);

  const { data: reservas, error } = await supabase.from('bookings')
    .select('customer_name,customer_phone,customer_email,booking_date,status')
    .neq('status', 'cancelled')
    .order('booking_date', { ascending: false })
    .limit(5000);
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  const porCliente = new Map();
  for (const r of reservas ?? []) {
    if (!r.customer_email) continue;
    const atual = porCliente.get(r.customer_phone) ??
      { nome: r.customer_name, email: r.customer_email, ultima: '', futuro: false };
    if (r.booking_date >= hojeISO && r.status === 'confirmed') atual.futuro = true;
    if (r.booking_date < hojeISO && r.booking_date > atual.ultima) atual.ultima = r.booking_date;
    porCliente.set(r.customer_phone, atual);
  }

  const sumidos = [...porCliente.entries()]
    .filter(([, c]) => c.ultima && !c.futuro && c.ultima <= limite);

  let enviados = 0;
  for (const [telefone, cliente] of sumidos) {
    const { data: jaEnviado } = await supabase.from('lembretes_retorno')
      .select('id').eq('customer_phone', telefone)
      .eq('ultima_visita', cliente.ultima).maybeSingle();
    if (jaEnviado) continue;

    const nome = String(cliente.nome || '').split(' ')[0];
    const site = Deno.env.get('SITE_URL') || '';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: Deno.env.get('EMAIL_REMETENTE'),
        to: cliente.email,
        subject: 'Estamos com saudades! Bora marcar um corte?',
        html: `<p>Olá, ${nome}!</p>
          <p>Faz um tempinho que você não aparece por aqui e estamos com saudades.</p>
          <p>Bora marcar um corte? É só agendar pelo site:
          <a href="${site}">${site}</a></p>
          <p>Te esperamos!<br>Barbearia Novo Estilo</p>
          <p style="color:#888;font-size:12px">Você recebe este e-mail porque já
          agendou conosco. Para não receber mais, responda pedindo a remoção.</p>`,
      }),
    });
    if (!resp.ok) continue;
    await supabase.from('lembretes_retorno').insert({
      customer_phone: telefone,
      customer_email: cliente.email,
      ultima_visita: cliente.ultima,
    });
    enviados++;
  }
  return Response.json({ clientesSumidos: sumidos.length, emailsEnviados: enviados });
});
