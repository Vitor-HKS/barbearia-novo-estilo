/* =========================================================
   ÁREA DO BARBEIRO
   - Supabase configurado: login real (Supabase Auth) e só quem
     estiver na tabela "admins" enxerga a agenda.
   - Sem Supabase: demonstração local, sem senha, lendo as reservas
     deste navegador. Serve só para testar a tela.
   ========================================================= */
(() => {
  const C = window.CONFIG;
  const DB = window.DB;
  const $ = s => document.querySelector(s);
  const demo = DB.modo !== 'supabase';

  const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-');
  const dataBR = s => {
    const [a, m, d] = s.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('pt-BR',
      { weekday: 'long', day: '2-digit', month: 'long' });
  };
  const dinheiro = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
  const esc = t => String(t ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomePro = id => (C.profissionais.find(p => p.id === id) || {}).nome || id;
  const statusTxt = { confirmed: 'Confirmada', completed: 'Concluída', cancelled: 'Cancelada' };

  let reservas = [];
  let bloqueios = [];

  /* ---------- dados ---------- */
  async function carregar() {
    const dia = $('#filtroData').value || iso(new Date());
    $('#painelErro').textContent = '';
    try {
      if (demo) {
        reservas = DB.lerLocal(DB.chaves.reservas).filter(a => a.data === dia);
        bloqueios = DB.lerLocal(DB.chaves.bloqueios).filter(b => b.data === dia);
      } else {
        const [r, b] = await Promise.all([
          DB.client.from('bookings').select('*').eq('booking_date', dia)
            .order('start_time'),
          DB.client.from('blocked_times').select('*').eq('block_date', dia)
            .order('start_time')
        ]);
        if (r.error) throw r.error;
        if (b.error) throw b.error;
        reservas = (r.data || []).map(x => ({
          id: x.id, proId: x.professional_id, pro: x.professional_name,
          servico: x.service_name, preco: x.price, minutos: x.duration_minutes,
          data: x.booking_date, hora: String(x.start_time).slice(0, 5),
          nome: x.customer_name, tel: x.customer_phone, status: x.status
        }));
        bloqueios = (b.data || []).map(x => ({
          id: x.id, proId: x.professional_id, data: x.block_date,
          inicio: String(x.start_time).slice(0, 5),
          fim: String(x.end_time).slice(0, 5), motivo: x.reason || ''
        }));
      }
    } catch {
      $('#painelErro').textContent = 'Não foi possível carregar a agenda. Verifique a conexão e clique em Atualizar.';
      reservas = []; bloqueios = [];
    }
    desenhar();
  }

  async function mudarStatus(reserva, status) {
    if (demo) {
      const lista = DB.lerLocal(DB.chaves.reservas)
        .map(a => a.id === reserva.id ? { ...a, status } : a);
      DB.gravarLocal(DB.chaves.reservas, lista);
    } else {
      const { error } = await DB.client.from('bookings')
        .update({ status }).eq('id', reserva.id);
      if (error) { $('#painelErro').textContent = 'Não foi possível atualizar a reserva.'; return; }
    }
    carregar();
  }


  /* ---------- calendário e horários no visual do site ---------- */
  const parseData = str => { const [a,m,d]=str.split('-').map(Number); return new Date(a,m-1,d); };
  const dataCurta = str => parseData(str).toLocaleDateString('pt-BR',
    { weekday:'short', day:'2-digit', month:'2-digit' });

  /* Desenha um calendário mensal em `box`.
     opcoes: { selecionado, min, max, desabilitar(dataIso), aoEscolher(dataIso) } */
  function desenharCalendario(box, opcoes) {
    let cursor = parseData(opcoes.selecionado || opcoes.min || iso(new Date()));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const hojeIso = iso(new Date());

    function render() {
      const ano = cursor.getFullYear(), mes = cursor.getMonth();
      const primeiro = new Date(ano, mes, 1);
      const diasNoMes = new Date(ano, mes + 1, 0).getDate();
      const titulo = primeiro.toLocaleDateString('pt-BR', { month:'long', year:'numeric' });
      const mesAnterior = iso(new Date(ano, mes, 0));
      const mesSeguinte = iso(new Date(ano, mes + 1, 1));
      let html = `<div class="cal-head">
          <button type="button" class="cal-nav" data-nav="-1" aria-label="Mês anterior"
            ${opcoes.min && mesAnterior < opcoes.min.slice(0,8)+'01' && mesAnterior < opcoes.min ? 'disabled' : ''}>‹</button>
          <b>${esc(titulo)}</b>
          <button type="button" class="cal-nav" data-nav="1" aria-label="Próximo mês"
            ${opcoes.max && mesSeguinte > opcoes.max ? 'disabled' : ''}>›</button>
        </div><div class="cal-grid">`;
      html += ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
        .map(d => `<span class="cal-semana">${d}</span>`).join('');
      for (let i = 0; i < primeiro.getDay(); i++) html += '<span class="cal-vazio"></span>';
      for (let d = 1; d <= diasNoMes; d++) {
        const diaIso = iso(new Date(ano, mes, d));
        const fora = (opcoes.min && diaIso < opcoes.min) ||
                     (opcoes.max && diaIso > opcoes.max) ||
                     (opcoes.desabilitar && opcoes.desabilitar(diaIso));
        html += `<button type="button" class="cal-dia${diaIso === hojeIso ? ' hoje' : ''}"
          data-dia="${diaIso}" aria-pressed="${diaIso === opcoes.selecionado}"
          aria-label="${esc(dataBR(diaIso))}" ${fora ? 'disabled' : ''}>${d}</button>`;
      }
      box.innerHTML = html + '</div>';
      box.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
        cursor = new Date(ano, mes + Number(b.dataset.nav), 1);
        render();
      }));
      box.querySelectorAll('[data-dia]').forEach(b => b.addEventListener('click', () => {
        opcoes.selecionado = b.dataset.dia;
        render();
        opcoes.aoEscolher(b.dataset.dia);
      }));
    }
    render();
  }

  /* Abre o calendário do site e devolve o dia escolhido. */
  function escolherDia({ titulo, selecionado, min, max, desabilitar }) {
    return new Promise(resolve => {
      const dlg = $('#calendarioDialog');
      $('#calendarioTitulo').textContent = titulo || 'Escolher dia';
      desenharCalendario($('#calendarioBox'), {
        selecionado, min, max, desabilitar,
        aoEscolher: dia => { dlg.close(); resolve(dia); }
      });
      const fechar = () => { dlg.removeEventListener('close', fechar); resolve(null); };
      dlg.addEventListener('close', fechar);
      dlg.showModal();
    });
  }

  /* Abre a grade de horários do site e devolve o horário escolhido. */
  function escolherHora({ titulo, selecionado, inicio = 7 * 60, fim = 21 * 60, passo = 30 }) {
    return new Promise(resolve => {
      const dlg = $('#horarioDialog');
      $('#horarioTitulo').textContent = titulo || 'Escolher horário';
      let html = '';
      for (let m = inicio; m <= fim; m += passo) {
        const h = DB.emHora(m);
        html += `<button type="button" class="opt" data-hora="${h}"
          aria-pressed="${h === selecionado}">${h}</button>`;
      }
      $('#horarioBox').innerHTML = html;
      $('#horarioBox').querySelectorAll('[data-hora]').forEach(b =>
        b.addEventListener('click', () => { dlg.close(); resolve(b.dataset.hora); }));
      const fechar = () => { dlg.removeEventListener('close', fechar); resolve(null); };
      dlg.addEventListener('close', fechar);
      dlg.showModal();
    });
  }

  /* Confirmação no visual do site (sem pop-up do navegador). */
  function confirmarNaTela(texto, rotuloSim) {
    return new Promise(resolve => {
      const dlg = $('#confirmarDialog');
      $('#confirmarTexto').textContent = texto;
      $('#confirmarSim').textContent = rotuloSim || 'Confirmar';
      const fim = valor => { dlg.close(); resolve(valor); };
      $('#confirmarSim').onclick = () => fim(true);
      $('#confirmarNao').onclick = () => fim(false);
      $('#confirmarFechar').onclick = () => fim(false);
      dlg.showModal();
    });
  }

  function atualizarRotulos() {
    const dia = $('#filtroData').value;
    $('#filtroDataBtn').textContent = dia ? dataCurta(dia) : 'Selecionar dia';
    const bloqDia = $('#bloqData').value;
    $('#bloqDataBtn').textContent = bloqDia ? dataCurta(bloqDia) : 'Selecionar dia';
    $('#bloqInicioBtn').textContent = $('#bloqInicio').value || '--:--';
    $('#bloqFimBtn').textContent = $('#bloqFim').value || '--:--';
  }




  /* ---------- relatórios, histórico, espera, aniversários ---------- */
  async function todasReservas() {
    if (demo) return DB.lerLocal(DB.chaves.reservas).map(a => ({
      nome: a.nome, tel: a.tel, email: a.clienteEmail || '', data: a.data,
      hora: a.hora, status: a.status, servico: a.servico, preco: a.preco,
      pro: a.pro, aniversario: a.aniversario || ''
    }));
    const { data, error } = await DB.client.from('bookings').select('*')
      .order('booking_date', { ascending: false }).limit(3000);
    if (error) throw error;
    return (data || []).map(x => ({
      nome: x.customer_name, tel: x.customer_phone, email: x.customer_email || '',
      data: x.booking_date, hora: String(x.start_time).slice(0, 5),
      status: x.status, servico: x.service_name, preco: Number(x.price),
      pro: x.professional_name, aniversario: x.customer_birthdate || ''
    }));
  }
  const brl = v => Number(v || 0).toLocaleString('pt-BR',
    { style: 'currency', currency: 'BRL' });
  const linkWhats = (tel, msg) =>
    `https://wa.me/55${String(tel || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;

  async function carregarExtras() {
    let todas = [];
    try { todas = await todasReservas(); } catch { return; }
    const hoje = iso(new Date());
    const amanhaD = new Date(); amanhaD.setDate(amanhaD.getDate() + 1);
    const amanha = iso(amanhaD);

    // Lembrar clientes de amanhã
    const deAmanha = todas.filter(r => r.data === amanha && r.status === 'confirmed')
      .sort((a, b) => a.hora.localeCompare(b.hora));
    $('#listaAmanha').innerHTML = deAmanha.length ? deAmanha.map(r => {
      const msg = `Olá, ${String(r.nome).split(' ')[0]}! Passando para lembrar do seu ` +
        `horário amanhã na ${C.nome}: ${r.servico} às ${r.hora}. Te esperamos! ` +
        `Se precisar remarcar, é só responder aqui.`;
      return `<article class="reserva"><div class="reserva-topo">
        <strong>${esc(r.nome)}</strong><span class="tag">${esc(r.hora)}</span></div>
        <p>${esc(r.servico)} · ${esc(r.tel)}</p>
        <div class="acoes"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
        href="${linkWhats(r.tel, msg)}">Lembrar no WhatsApp</a></div></article>`;
    }).join('') : '<p class="vazio">Nenhum horário marcado para amanhã.</p>';

    // Relatórios dos últimos 30 dias
    const inicio = new Date(); inicio.setDate(inicio.getDate() - 30);
    const recentes = todas.filter(r => r.data >= iso(inicio) && r.data <= hoje &&
      r.status !== 'cancelled');
    const faturamento = recentes.reduce((soma, r) => soma + Number(r.preco || 0), 0);
    const porServico = {};
    recentes.forEach(r => porServico[r.servico] = (porServico[r.servico] || 0) + 1);
    const topServico = Object.entries(porServico).sort((a, b) => b[1] - a[1])[0];
    const clientes = new Set(recentes.map(r => String(r.tel).replace(/\D/g, '')));
    $('#relatorios').innerHTML = [
      ['Atendimentos (30 dias)', recentes.length],
      ['Faturamento previsto', brl(faturamento)],
      ['Serviço mais vendido', topServico ? `${topServico[0]} (${topServico[1]}x)` : '—'],
      ['Clientes atendidos', clientes.size]
    ].map(([rotulo, valor]) => `<div class="card stat"><span>${esc(rotulo)}</span>
      <strong>${esc(valor)}</strong></div>`).join('');

    // Aniversariantes do mês
    const mes = hoje.slice(5, 7);
    const aniversariantes = [...new Map(todas
      .filter(r => r.aniversario && r.aniversario.slice(5, 7) === mes)
      .map(r => [String(r.tel).replace(/\D/g, ''), r])).values()];
    $('#listaAniversarios').innerHTML = aniversariantes.length
      ? aniversariantes.map(r => {
          const msg = `Olá, ${String(r.nome).split(' ')[0]}! A equipe da ${C.nome} ` +
            `te deseja um feliz aniversário! Que tal comemorar com um corte novo? ` +
            `Agende pelo site e ganhe um acabamento por nossa conta.`;
          return `<article class="reserva"><div class="reserva-topo">
            <strong>${esc(r.nome)}</strong><span class="tag">dia ${esc(r.aniversario.slice(8, 10))}</span></div>
            <div class="acoes"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
            href="${linkWhats(r.tel, msg)}">Parabenizar no WhatsApp</a></div></article>`;
        }).join('')
      : '<p class="vazio">Nenhum aniversariante cadastrado neste mês. ' +
        'A data é pedida quando o cliente cria conta no site.</p>';

    // Lista de espera
    let espera = [];
    try {
      if (demo) espera = DB.lerLocal(DB.chaves.espera)
        .filter(x => x.status === 'waiting' && x.data >= hoje);
      else {
        const { data } = await DB.client.from('waitlist').select('*')
          .eq('status', 'waiting').gte('wanted_date', hoje).order('created_at');
        espera = (data || []).map(x => ({ nome: x.customer_name, tel: x.customer_phone,
          servico: x.service_name, data: x.wanted_date }));
      }
    } catch { espera = []; }
    $('#listaEspera').innerHTML = espera.length ? espera.map(x => {
      const msg = `Olá, ${String(x.nome).split(' ')[0]}! Abriu uma vaga na ${C.nome} ` +
        `para ${dataBR(x.data)}. Quer que eu reserve para você?`;
      return `<article class="reserva"><div class="reserva-topo">
        <strong>${esc(x.nome)}</strong><span class="tag">${dataBR(x.data)}</span></div>
        <p>${esc(x.servico)} · ${esc(x.tel)}</p>
        <div class="acoes"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
        href="${linkWhats(x.tel, msg)}">Avisar que abriu vaga</a></div></article>`;
    }).join('') : '<p class="vazio">Ninguém na lista de espera.</p>';

    // Histórico do cliente (busca)
    $('#historicoForm').onsubmit = ev => {
      ev.preventDefault();
      const termo = $('#historicoBusca').value.trim().toLowerCase();
      const digitos = termo.replace(/\D/g, '');
      const achadas = todas.filter(r => r.status !== 'cancelled' &&
        (r.nome.toLowerCase().includes(termo) ||
         (digitos && String(r.tel).replace(/\D/g, '').includes(digitos))));
      if (!achadas.length) {
        $('#historicoResultado').innerHTML = '<p class="vazio">Nenhum cliente encontrado.</p>';
        return;
      }
      const total = achadas.reduce((soma, r) => soma + Number(r.preco || 0), 0);
      const ultima = achadas.map(r => r.data).sort().pop();
      const servicos = {};
      achadas.forEach(r => servicos[r.servico] = (servicos[r.servico] || 0) + 1);
      const favorito = Object.entries(servicos).sort((a, b) => b[1] - a[1])[0];
      $('#historicoResultado').innerHTML = `<article class="reserva">
        <div class="reserva-topo"><strong>${esc(achadas[0].nome)}</strong>
        <span class="tag">${achadas.length} visita(s)</span></div>
        <p>Última visita: ${dataBR(ultima)} · Total já gasto: ${brl(total)} ·
        Serviço favorito: ${esc(favorito ? favorito[0] : '—')}</p></article>`;
    };
  }

  $('#valeForm')?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const valor = Number($('#valeValor').value || 0);
    try {
      const codigo = await DB.gerarValePresente(valor);
      $('#valeResultado').textContent =
        `Vale-presente de ${brl(valor)} gerado: código ${codigo}. ` +
        'Anote e entregue ao cliente; ele apresenta na barbearia.';
    } catch {
      $('#valeResultado').textContent = 'Não foi possível gerar o vale agora.';
    }
  });

  /* ---------- clientes sumidos (retenção) ---------- */
  function mensagemRetorno(cliente) {
    const nome = (cliente.nome || '').split(' ')[0];
    return `Olá, ${nome}! Aqui é da ${C.nome}. Faz um tempinho que você não ` +
      `aparece por aqui e estamos com saudades. Bora marcar um corte? ` +
      `É só responder esta mensagem ou agendar pelo site. Te esperamos!`;
  }

  async function carregarSumidos() {
    const caixa = $('#listaSumidos');
    if (!caixa) return;
    const limite = Number($('#sumidosDias').value || 30);
    let reservas = [];
    try {
      if (DB.modo === 'demo') {
        reservas = DB.lerLocal(DB.chaves.reservas).map(a => ({
          nome: a.nome, tel: a.tel, email: a.clienteEmail || '',
          data: a.data, status: a.status, servico: a.servico
        }));
      } else {
        const { data, error } = await DB.client.from('bookings')
          .select('customer_name,customer_phone,customer_email,booking_date,status,service_name')
          .order('booking_date', { ascending: false }).limit(2000);
        if (error) throw error;
        reservas = (data || []).map(x => ({
          nome: x.customer_name, tel: x.customer_phone, email: x.customer_email || '',
          data: x.booking_date, status: x.status, servico: x.service_name
        }));
      }
    } catch {
      caixa.innerHTML = '<p class="vazio">Não foi possível carregar os clientes agora.</p>';
      return;
    }
    const hoje = iso(new Date());
    const porCliente = new Map();
    for (const r of reservas) {
      if (r.status === 'cancelled') continue;
      const chave = (r.tel || r.email || r.nome || '').replace(/\D/g, '') || r.email;
      if (!chave) continue;
      const atual = porCliente.get(chave) ||
        { nome: r.nome, tel: r.tel, email: r.email, ultima: '', futuro: false, visitas: 0 };
      atual.email = atual.email || r.email;
      if (r.data >= hoje && r.status === 'confirmed') atual.futuro = true;
      if (r.data < hoje) {
        atual.visitas++;
        if (r.data > atual.ultima) { atual.ultima = r.data; atual.servico = r.servico; }
      }
      porCliente.set(chave, atual);
    }
    const sumidos = [...porCliente.values()]
      .filter(c => c.ultima && !c.futuro)
      .map(c => ({ ...c, dias: Math.floor((new Date(hoje) - new Date(c.ultima)) / 86400000) }))
      .filter(c => c.dias >= limite)
      .sort((a, b) => b.dias - a.dias);

    if (!sumidos.length) {
      caixa.innerHTML = `<p class="vazio">Nenhum cliente sumido há ${limite} dias ou mais. ` +
        'Quando alguém passar do prazo sem marcar, aparece aqui.</p>';
      return;
    }
    caixa.innerHTML = sumidos.map(c => {
      const msg = encodeURIComponent(mensagemRetorno(c));
      const tel = String(c.tel || '').replace(/\D/g, '');
      const whats = tel ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
        href="https://wa.me/55${tel}?text=${msg}">Chamar no WhatsApp</a>` : '';
      const email = c.email ? `<a class="btn btn-ghost btn-sm"
        href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Estamos com saudades! Bora marcar um corte?')}&body=${msg}">Enviar e-mail</a>` : '';
      return `<article class="reserva">
        <div class="reserva-topo"><strong>${esc(c.nome)}</strong>
          <span class="tag">${c.dias} dias sem vir</span></div>
        <p>Última visita: ${dataBR(c.ultima)}${c.servico ? ' · ' + esc(c.servico) : ''}
          · ${c.visitas} visita(s) registrada(s)</p>
        <p>${esc(c.tel || '')}${c.email ? ' · ' + esc(c.email) : ''}</p>
        <div class="acoes">${whats}${email}</div>
      </article>`;
    }).join('');
  }
  $('#sumidosDias')?.addEventListener('change', carregarSumidos);

  /* ---------- remarcar com calendário e horários do site ---------- */
  let remarcarEstado = null;

  async function remarcar(reserva) {
    const hoje = new Date();
    const limite = new Date(); limite.setDate(limite.getDate() + C.diasAbertos);
    remarcarEstado = { reserva, dia: null, hora: null, ocupados: [] };
    $('#remarcarInfo').textContent =
      `${reserva.nome} · ${reserva.servico} com ${reserva.pro || nomePro(reserva.proId)}` +
      ` — atualmente ${dataBR(reserva.data)} às ${reserva.hora}.`;
    $('#remarcarErro').textContent = '';
    $('#remarcarResumo').textContent = '';
    $('#remarcarConfirmar').disabled = true;
    $('#remarcarHorarios').innerHTML = '<p class="note">Carregando horários...</p>';
    if (!$('#remarcarDialog').open) $('#remarcarDialog').showModal();

    try {
      remarcarEstado.ocupados = await DB.ocupados(
        reserva.proId, iso(hoje), iso(limite));
    } catch {
      $('#remarcarErro').textContent = 'Não foi possível carregar os horários. Verifique a conexão.';
    }
    // A própria reserva não conta como ocupação ao remarcar.
    remarcarEstado.ocupados = remarcarEstado.ocupados.filter(o =>
      !(o.data === reserva.data && o.hora === reserva.hora && o.minutos === reserva.minutos));

    desenharCalendario($('#remarcarCalendario'), {
      selecionado: null,
      min: iso(hoje),
      max: iso(limite),
      desabilitar: dia => !horariosLivres(dia).length,
      aoEscolher: dia => {
        remarcarEstado.dia = dia;
        remarcarEstado.hora = null;
        desenharHorariosRemarcar();
      }
    });
    $('#remarcarHorarios').innerHTML =
      '<p class="note">Selecione um dia para ver os horários livres.</p>';
  }

  /* Horários livres do barbeiro num dia, respeitando o expediente,
     a duração do serviço, reservas e bloqueios. */
  function horariosLivres(dia) {
    const { reserva, ocupados } = remarcarEstado;
    const expediente = C.horarios[parseData(dia).getDay()];
    if (!expediente || C.datasFechadas.includes(dia)) return [];
    const agora = new Date();
    const minimo = dia === iso(agora) ? agora.getHours() * 60 + agora.getMinutes() : -1;
    const livres = [];
    for (let m = DB.emMin(expediente[0]);
         m + reserva.minutos <= DB.emMin(expediente[1]);
         m += C.intervaloMinutos) {
      if (m <= minimo) continue;
      const ocupado = ocupados.some(o => o.data === dia &&
        m < DB.emMin(o.hora) + o.minutos && DB.emMin(o.hora) < m + reserva.minutos);
      if (!ocupado) livres.push(DB.emHora(m));
    }
    return livres;
  }

  function desenharHorariosRemarcar() {
    const { dia, hora } = remarcarEstado;
    const livres = horariosLivres(dia);
    $('#remarcarHorarios').innerHTML = livres.length
      ? '<div class="grid">' + livres.map(h =>
          `<button type="button" class="opt" data-hora="${h}"
             aria-pressed="${h === hora}">${h}</button>`).join('') + '</div>'
      : '<p class="note">Nenhum horário livre neste dia. Escolha outro dia.</p>';
    $('#remarcarHorarios').querySelectorAll('[data-hora]').forEach(b =>
      b.addEventListener('click', () => {
        remarcarEstado.hora = b.dataset.hora;
        desenharHorariosRemarcar();
      }));
    const { reserva } = remarcarEstado;
    const mudou = dia && hora && !(dia === reserva.data && hora === reserva.hora);
    $('#remarcarResumo').textContent = dia && hora
      ? `${dataCurta(dia)} às ${hora}` : '';
    $('#remarcarConfirmar').disabled = !mudou;
  }

  async function confirmarRemarcacao() {
    const { reserva, dia: novaData, hora: novaHora } = remarcarEstado;
    if (!novaData || !novaHora) return;
    const btn = $('#remarcarConfirmar');
    btn.disabled = true;
    btn.textContent = 'Reagendando...';
    try {
      if (demo) {
        const fimNovo = DB.emMin(novaHora) + reserva.minutos;
        const conflitoReserva = DB.lerLocal(DB.chaves.reservas).some(a =>
          a.id !== reserva.id && a.proId === reserva.proId && a.data === novaData &&
          a.status !== 'cancelled' &&
          DB.emMin(novaHora) < DB.emMin(a.hora) + a.minutos && DB.emMin(a.hora) < fimNovo);
        const conflitoBloqueio = DB.lerLocal(DB.chaves.bloqueios).some(b =>
          b.proId === reserva.proId && b.data === novaData &&
          DB.emMin(novaHora) < DB.emMin(b.fim) && DB.emMin(b.inicio) < fimNovo);
        if (conflitoReserva || conflitoBloqueio) throw new Error('OCUPADO');
        DB.gravarLocal(DB.chaves.reservas, DB.lerLocal(DB.chaves.reservas)
          .map(a => a.id === reserva.id ? { ...a, data: novaData, hora: novaHora } : a));
      } else {
        // A regra de conflito no banco recusa se o novo horário estiver ocupado.
        const { error } = await DB.client.from('bookings')
          .update({ booking_date: novaData, start_time: novaHora }).eq('id', reserva.id);
        if (error) throw new Error('OCUPADO');
      }
    } catch {
      btn.disabled = false;
      btn.textContent = 'Confirmar novo horário';
      $('#remarcarErro').textContent =
        'Esse horário acabou de ficar indisponível. Escolha outro.';
      remarcar(reserva);
      return;
    }
    btn.textContent = 'Confirmar novo horário';
    $('#remarcarDialog').close();
    $('#filtroData').value = novaData;
    atualizarRotulos();
    carregar();
    avisarReagendamento(reserva, novaData, novaHora);
  }

  /* Monta a mensagem com o telefone de quem agendou e abre o
     WhatsApp já preenchido. Se o navegador bloquear a abertura
     automática, fica o botão no diálogo para enviar com um toque. */
  function avisarReagendamento(reserva, novaData, novaHora) {
    const primeiroNome = String(reserva.nome || '').trim().split(' ')[0];
    const msg =
      `Olá, ${primeiroNome}! Aqui é da Barbearia Novo Estilo.\n` +
      `Precisamos reagendar o seu agendamento de ${reserva.servico} ` +
      `(era ${dataBR(reserva.data)} às ${reserva.hora}).\n` +
      `Podemos reagendar para ${dataBR(novaData)} às ${novaHora}, ` +
      `com ${reserva.pro || nomePro(reserva.proId)}?\n` +
      `Me confirma por aqui, por favor. Obrigado!`;
    const fone = String(reserva.tel || '').replace(/\D/g, '');
    const link = `https://wa.me/55${fone}?text=${encodeURIComponent(msg)}`;
    $('#whatsMsg').textContent = msg;
    $('#whatsEnviar').href = link;
    const dlg = $('#whatsDialog');
    if (!dlg.open) dlg.showModal();
    window.open(link, '_blank', 'noopener');
  }

  async function criarBloqueio(ev) {
    ev.preventDefault();
    const b = {
      proId: $('#bloqPro').value,
      data: $('#bloqData').value,
      inicio: $('#bloqInicio').value,
      fim: $('#bloqFim').value,
      motivo: $('#bloqMotivo').value.trim()
    };
    if (!b.data || !b.inicio || !b.fim) {
      $('#painelErro').textContent = 'Escolha o dia e os horários do bloqueio.';
      return;
    }
    if (DB.emMin(b.fim) <= DB.emMin(b.inicio)) {
      $('#painelErro').textContent = 'O fim do bloqueio precisa ser depois do início.';
      return;
    }
    if (demo) {
      const novo = { ...b, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
      DB.gravarLocal(DB.chaves.bloqueios, [...DB.lerLocal(DB.chaves.bloqueios), novo]);
    } else {
      const { error } = await DB.client.from('blocked_times').insert({
        professional_id: b.proId, block_date: b.data,
        start_time: b.inicio, end_time: b.fim, reason: b.motivo || null
      });
      if (error) {
        $('#painelErro').textContent = 'Não deu para bloquear: já existe reserva ou bloqueio nesse período.';
        return;
      }
    }
    $('#filtroData').value = b.data;
    ev.target.reset();
    montarSelects();
    atualizarRotulos();
    carregar();
  }

  async function apagarBloqueio(b) {
    if (demo) {
      DB.gravarLocal(DB.chaves.bloqueios,
        DB.lerLocal(DB.chaves.bloqueios).filter(x => x.id !== b.id));
    } else {
      const { error } = await DB.client.from('blocked_times').delete().eq('id', b.id);
      if (error) { $('#painelErro').textContent = 'Não foi possível remover o bloqueio.'; return; }
    }
    carregar();
  }

  /* ---------- tela ---------- */
  function desenhar() {
    const dia = $('#filtroData').value;
    const filtro = $('#filtroPro').value;
    const lista = reservas
      .filter(a => !filtro || a.proId === filtro)
      .sort((a, b) => a.hora.localeCompare(b.hora));
    const ativas = lista.filter(a => a.status !== 'cancelled');
    const receita = ativas.reduce((s, a) => s + Number(a.preco || 0), 0);

    $('#resumoDia').textContent = dataBR(dia) + (demo
      ? ' · demonstração local (reservas deste navegador)'
      : ' · agenda compartilhada em tempo real');
    $('#stats').innerHTML = `
      <div class="stat"><b>${ativas.length}</b><span>reservas no dia</span></div>
      <div class="stat"><b>${dinheiro(receita)}</b><span>valor previsto</span></div>
      <div class="stat"><b>${lista.filter(a => a.status === 'completed').length}</b><span>atendimentos concluídos</span></div>`;

    $('#listaReservas').innerHTML = lista.length ? lista.map(a => `
      <article class="reserva ${esc(a.status)}">
        <div class="hora">${esc(a.hora)}<small>${esc(a.minutos)} min</small></div>
        <div>
          <h3>${esc(a.nome)}<span class="tag ${esc(a.status)}">${esc(statusTxt[a.status] || a.status)}</span></h3>
          <p>${esc(a.servico)} · ${dinheiro(a.preco)} · com ${esc(a.pro || nomePro(a.proId))}</p>
          <p>Telefone: <a href="https://wa.me/55${esc(String(a.tel).replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(a.tel)}</a></p>
        </div>
        <div class="acoes">
          ${a.status === 'confirmed' ? `
            <button class="btn btn-sm" data-acao="completed" data-id="${esc(a.id)}">Concluir</button>
            <button class="btn btn-ghost btn-sm" data-acao="remarcar" data-id="${esc(a.id)}">Remarcar</button>
            <button class="btn btn-ghost btn-sm" data-acao="cancelled" data-id="${esc(a.id)}">Cancelar</button>` : ''}
          ${a.status === 'cancelled' ? `
            <button class="btn btn-ghost btn-sm" data-acao="confirmed" data-id="${esc(a.id)}">Reativar</button>` : ''}
        </div>
      </article>`).join('')
      : '<p class="vazio">Nenhuma reserva neste dia.</p>';

    const bl = bloqueios.filter(b => !filtro || b.proId === filtro)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
    $('#listaBloqueios').innerHTML = bl.map(b => `
      <div class="bloqueio">
        <span><b>${esc(b.inicio)}–${esc(b.fim)}</b> · ${esc(nomePro(b.proId))}${b.motivo ? ' · ' + esc(b.motivo) : ''}</span>
        <button class="btn btn-ghost btn-sm" data-bloqueio="${esc(b.id)}">Remover bloqueio</button>
      </div>`).join('');
  }

  function montarSelects() {
    const opcoes = C.profissionais
      .map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
    const atual = $('#filtroPro').value;
    $('#filtroPro').innerHTML = '<option value="">Todos</option>' + opcoes;
    $('#filtroPro').value = atual;
    $('#bloqPro').innerHTML = opcoes;
    $('#bloqData').value = $('#filtroData').value;
    atualizarRotulos();
  }

  function mostrarPainel() {
    $('#loginBox').hidden = true;
    $('#painel').hidden = false;
    $('#sair').hidden = demo;
    montarSelects();
    carregar();
    carregarSumidos();
    carregarExtras();
  }

  /* ---------- login ---------- */
  async function iniciar() {
    $('#modo').textContent = demo ? 'Modo demonstração local' : 'Agenda online';
    $('#filtroData').value = iso(new Date());
    atualizarRotulos();

    if (demo) {
      $('#loginBox').hidden = false;
      $('#campoEmail').hidden = true;
      $('#campoSenha').hidden = true;
      $('#email').required = false;
      $('#senha').required = false;
      $('#loginNote').textContent =
        'O Supabase ainda não foi configurado, então esta é só uma demonstração: ' +
        'sem senha e com as reservas feitas neste navegador. Configure o Supabase ' +
        '(veja o LEIA-ME) para o login de verdade e a agenda compartilhada.';
      $('#loginBtn').textContent = 'Ver demonstração';
      return;
    }

    const { data } = await DB.client.auth.getSession();
    if (data.session) {
      if (await ehAdmin()) return mostrarPainel();
      await DB.client.auth.signOut();
      $('#loginErro').textContent = 'Este usuário não está autorizado como barbeiro/admin.';
    }
    $('#loginBox').hidden = false;
    $('#loginNote').textContent = 'Acesso restrito à equipe da barbearia.';
  }

  async function ehAdmin() {
    const { data, error } = await DB.client.from('admins').select('user_id').limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  }

  $('#loginForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (demo) return mostrarPainel();
    $('#loginBtn').disabled = true;
    $('#loginErro').textContent = '';
    const { error } = await DB.client.auth.signInWithPassword({
      email: $('#email').value.trim(),
      password: $('#senha').value
    });
    $('#loginBtn').disabled = false;
    if (error) {
      $('#loginErro').textContent = 'E-mail ou senha incorretos.';
      return;
    }
    if (!(await ehAdmin())) {
      await DB.client.auth.signOut();
      $('#loginErro').textContent = 'Este usuário não está autorizado como barbeiro/admin.';
      return;
    }
    mostrarPainel();
  });

  $('#whatsFechar').addEventListener('click', () => $('#whatsDialog').close());
  $('#whatsAgoraNao').addEventListener('click', () => $('#whatsDialog').close());
  $('#whatsEnviar').addEventListener('click', () => $('#whatsDialog').close());
  $('#sair').addEventListener('click', async () => {
    if (!demo) await DB.client.auth.signOut();
    location.reload();
  });
  $('#atualizar').addEventListener('click', carregar);
  $('#filtroDataBtn').addEventListener('click', async () => {
    const dia = await escolherDia({
      titulo: 'Ver agenda do dia',
      selecionado: $('#filtroData').value
    });
    if (!dia) return;
    $('#filtroData').value = dia;
    montarSelects();
    carregar();
  });
  $('#bloqDataBtn').addEventListener('click', async () => {
    const dia = await escolherDia({
      titulo: 'Dia do bloqueio',
      selecionado: $('#bloqData').value || iso(new Date()),
      min: iso(new Date())
    });
    if (!dia) return;
    $('#bloqData').value = dia;
    atualizarRotulos();
  });
  $('#bloqInicioBtn').addEventListener('click', async () => {
    const hora = await escolherHora({
      titulo: 'Bloquear a partir das',
      selecionado: $('#bloqInicio').value
    });
    if (!hora) return;
    $('#bloqInicio').value = hora;
    atualizarRotulos();
  });
  $('#bloqFimBtn').addEventListener('click', async () => {
    const hora = await escolherHora({
      titulo: 'Bloquear até às',
      selecionado: $('#bloqFim').value
    });
    if (!hora) return;
    $('#bloqFim').value = hora;
    atualizarRotulos();
  });
  $('#calendarioFechar').addEventListener('click', () => $('#calendarioDialog').close());
  $('#horarioFechar').addEventListener('click', () => $('#horarioDialog').close());
  $('#remarcarFechar').addEventListener('click', () => $('#remarcarDialog').close());
  $('#remarcarCancelar').addEventListener('click', () => $('#remarcarDialog').close());
  $('#remarcarConfirmar').addEventListener('click', confirmarRemarcacao);
  $('#filtroPro').addEventListener('change', desenhar);
  $('#bloqueioForm').addEventListener('submit', criarBloqueio);
  document.addEventListener('click', ev => {
    const btn = ev.target.closest('[data-acao]');
    if (btn) {
      const reserva = reservas.find(a => String(a.id) === btn.dataset.id);
      if (!reserva) return;
      if (btn.dataset.acao === 'remarcar') remarcar(reserva);
      else if (btn.dataset.acao !== 'cancelled') mudarStatus(reserva, btn.dataset.acao);
      else confirmarNaTela(
        `Cancelar a reserva de ${reserva.nome} às ${reserva.hora}? O horário volta a ficar livre.`,
        'Cancelar reserva'
      ).then(ok => { if (ok) mudarStatus(reserva, 'cancelled'); });
      return;
    }
    const bloq = ev.target.closest('[data-bloqueio]');
    if (bloq) {
      const b = bloqueios.find(x => String(x.id) === bloq.dataset.bloqueio);
      if (b) apagarBloqueio(b);
    }
  });

  iniciar();
})();
