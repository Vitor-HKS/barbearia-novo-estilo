(() => {
  const C = window.CONFIG;
  const DB = window.DB;
  const { el, dinheiro, duracao } = window.UT;
  const $ = s => document.querySelector(s);
  const ETAPAS = ['Serviço', 'Barbeiro', 'Data', 'Horário', 'Dados', 'Pronto'];

  const dlg = $('#booking'), corpo = $('#bkBody'), erro = $('#bkErro'), rodape = $('#bkFoot');
  const voltar = $('#bkVoltar'), avancar = $('#bkAvancar');
  let st = {}, passo = 0, vendoLista = false;

  /* ---------- disponibilidade (banco compartilhado ou demo local) ---------- */
  let ocupadosCache = [];   // [{data, hora, minutos}] do profissional escolhido
  let carregando = false;

  async function carregarOcupados() {
    if (!st.pro) { ocupadosCache = []; return; }
    carregando = true;
    try {
      const hoje = new Date();
      const fim = new Date(); fim.setDate(fim.getDate() + C.diasAbertos);
      ocupadosCache = await DB.ocupados(st.pro.id, iso(hoje), iso(fim));
    } catch {
      ocupadosCache = [];
      erro.textContent = 'Não foi possível carregar os horários. Verifique sua conexão e tente de novo.';
    } finally {
      carregando = false;
      if (dlg.open && !vendoLista && passo >= 2 && passo <= 3) desenhar();
    }
  }

  /* ---------- datas e horários ---------- */
  const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const data = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const emMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const emHora = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const dataBR = (s, o) => data(s).toLocaleDateString('pt-BR', o || { weekday: 'long', day: '2-digit', month: 'long' });

  // Conflito = mesmo profissional, mesmo dia e intervalos que se cruzam
  // (reservas de outros clientes e bloqueios do barbeiro entram aqui)
  function ocupado(dia, inicio, minutos) {
    return ocupadosCache.some(a => a.data === dia &&
      inicio < emMin(a.hora) + a.minutos && emMin(a.hora) < inicio + minutos);
  }
  function horarios(dia) {
    const exp = C.horarios[data(dia).getDay()];
    if (!exp || C.datasFechadas.includes(dia)) return [];
    const agora = new Date(), lista = [];
    const minimo = dia === iso(agora) ? agora.getHours() * 60 + agora.getMinutes() : -1;
    for (let m = emMin(exp[0]); m + st.servico.minutos <= emMin(exp[1]); m += C.intervaloMinutos) {
      if (m > minimo) lista.push({ hora: emHora(m), livre: !ocupado(dia, m, st.servico.minutos) });
    }
    return lista;
  }

  /* ---------- telas ---------- */
  const escolha = (marcado, onclick, ...filhos) =>
    el('button', { type: 'button', className: 'opt', 'aria-pressed': String(marcado), onclick }, ...filhos);
  const info = (t, s) => el('span', {}, el('b', {}, t), el('small', {}, s));

  function marcar(campo, valor) {
    st[campo] = valor;
    // mudar uma etapa anterior invalida o horário escolhido
    if (campo !== 'hora') st.hora = null;
    if (campo === 'pro') carregarOcupados();
    const rolagem = corpo.scrollTop;
    const foco = [...corpo.querySelectorAll('.opt')].indexOf(document.activeElement);
    desenhar();
    corpo.scrollTop = rolagem;
    corpo.querySelectorAll('.opt')[foco]?.focus();
  }

  const telas = [
    () => [el('h3', {}, 'Qual serviço?'), el('div', { className: 'opts' }, ...C.servicos.map(s =>
      escolha(st.servico === s, () => marcar('servico', s),
        info(s.nome, duracao(s.minutos)), el('span', { className: 'price' }, dinheiro(s.preco)))))],

    () => [el('h3', {}, 'Com quem?'), el('div', { className: 'opts' }, ...C.profissionais.map(p =>
      escolha(st.pro === p, () => marcar('pro', p), el('img', { src: p.foto, alt: '' }), info(p.nome, p.funcao))))],

    () => {
      if (carregando) return [el('h3', {}, 'Qual dia?'), el('p', {}, 'Carregando horários...')];
      const botoes = [];
      for (let i = 0; i <= C.diasAbertos; i++) {
        const d = new Date(); d.setDate(d.getDate() + i);
        const dia = iso(d), livre = horarios(dia).some(h => h.livre);
        const b = escolha(st.dia === dia, () => marcar('dia', dia),
          info(dataBR(dia, { day: '2-digit', month: '2-digit' }), dataBR(dia, { weekday: 'short' })));
        b.setAttribute('aria-label', dataBR(dia) + (livre ? '' : ', lotado, lista de espera'));
        botoes.push(b);
      }
      return [el('h3', {}, 'Qual dia?'), el('div', { className: 'grid' }, ...botoes)];
    },

    () => {
      if (carregando) return [el('h3', {}, 'Horários'), el('p', {}, 'Carregando horários...')];
      const lista = horarios(st.dia);
      return [el('h3', {}, 'Horários em ' + dataBR(st.dia)),
        lista.some(h => h.livre)
          ? el('div', { className: 'grid' }, ...lista.map(h => {
              const b = escolha(st.hora === h.hora, () => marcar('hora', h.hora), h.hora);
              b.disabled = !h.livre;
              if (!h.livre) b.setAttribute('aria-label', h.hora + ', ocupado');
              return b;
            }))
          : el('div', {},
              el('p', {}, 'Este dia está lotado. Entre na lista de espera: se abrir uma vaga, a barbearia te chama no WhatsApp.'),
              (() => {
                const nomeE = el('input', { placeholder: 'Seu nome', value: st.nome || '' });
                const telE = el('input', { placeholder: 'Telefone com DDD', type: 'tel', value: st.tel || '' });
                const btnE = el('button', { type: 'button', className: 'btn' }, 'Entrar na lista de espera');
                btnE.onclick = async () => {
                  if (nomeE.value.trim().length < 2 || telE.value.replace(/\D/g, '').length < 10) {
                    erro.textContent = 'Informe nome e telefone com DDD para a lista de espera.';
                    return;
                  }
                  btnE.disabled = true;
                  try {
                    await DB.entrarListaEspera({ proId: st.pro.id, servico: st.servico.nome,
                      data: st.dia, nome: nomeE.value.trim(), tel: telE.value });
                    btnE.textContent = 'Você entrou na lista de espera';
                  } catch {
                    btnE.disabled = false;
                    erro.textContent = 'Não foi possível entrar na lista agora.';
                  }
                };
                return el('form', { noValidate: true, onsubmit: e => e.preventDefault() },
                  el('label', { className: 'field' }, 'Nome', nomeE),
                  el('label', { className: 'field' }, 'Telefone com DDD', telE), btnE);
              })()),
        C.horariosConfirmados ? null : el('p', { className: 'note' }, 'Horários provisórios, sujeitos a confirmação.')];
    },

    () => {
      const nome = el('input', { name: 'nome', autocomplete: 'name', maxLength: 60, value: st.nome || '' });
      const tel = el('input', { name: 'tel', type: 'tel', autocomplete: 'tel-national', inputMode: 'numeric', placeholder: '(31) 90000-0000', value: st.tel || '' });
      nome.oninput = () => st.nome = nome.value;
      tel.oninput = () => {
        const n = tel.value.replace(/\D/g, '').slice(0, 11);
        const meio = n.length > 10 ? 7 : 6;
        tel.value = n.length <= 2 ? n : '(' + n.slice(0, 2) + ') ' + n.slice(2, meio) + (n.length > meio ? '-' + n.slice(meio) : '');
        st.tel = tel.value;
      };
      const form = el('form', { noValidate: true, onsubmit: e => { e.preventDefault(); confirmar(); } },
        el('label', { className: 'field' }, 'Seu nome', nome),
        el('label', { className: 'field' }, 'Telefone com DDD', tel));
      const pix = C.pix || {};
      const precisaSinal = pix.chave && st.servico.preco >= (pix.servicosAcimaDe || 200);
      const sinal = precisaSinal
        ? el('div', { className: 'note' },
            el('p', {}, `Este serviço pede sinal de ${pix.percentual}% via Pix para segurar o horário: ` +
              dinheiro(st.servico.preco * pix.percentual / 100) + '.'),
            el('p', {}, 'Chave Pix: ' + pix.chave),
            el('button', { type: 'button', className: 'btn btn-ghost btn-sm',
              onclick: ev => { navigator.clipboard?.writeText(pix.chave);
                ev.target.textContent = 'Chave copiada'; } }, 'Copiar chave Pix'),
            el('p', {}, 'Depois de pagar, confirme o agendamento e envie o comprovante no WhatsApp da barbearia.'))
        : null;
      return [el('h3', {}, 'Seus dados'), form, tabela(st.agora()), sinal,
        el('p', { className: 'note' }, DB.modo === 'supabase'
          ? 'Seu nome e telefone vão só para a barbearia, para confirmar o horário.'
          : 'Modo demonstração: seu nome e telefone ficam salvos neste navegador.')];
    },

    () => {
      const a = st.final;
      const partes = [el('h3', {}, 'Agendamento registrado'), tabela(a)];
      if (C.whatsapp) {
        const msg = `Olá! Quero confirmar meu horário:\n${a.servico} com ${a.pro}\n${dataBR(a.data)} às ${a.hora}\nNome: ${a.nome}\nTelefone: ${a.tel}`;
        partes.push(el('p', {}, 'Envie pelo WhatsApp para a barbearia receber seu pedido.'),
          el('a', { className: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(msg)}` }, 'Enviar pelo WhatsApp'));
      } else {
        partes.push(el('p', { className: 'note' }, DB.modo === 'supabase'
          ? 'Horário reservado. A barbearia já consegue ver seu agendamento no painel dela.'
          : 'Modo demonstração: este registro está salvo somente neste aparelho. Confirme o horário diretamente com a barbearia.'));
      }
      return partes;
    }
  ];

  st.agora = null;
  function resumoAtual() {
    return { servicoId: st.servico.id, servico: st.servico.nome, preco: st.servico.preco, minutos: st.servico.minutos, proId: st.pro.id, pro: st.pro.nome, data: st.dia, hora: st.hora };
  }
  function tabela(a) {
    const linhas = [['Serviço', a.servico], ['Profissional', a.pro], ['Data', dataBR(a.data)],
      ['Horário', a.hora + ' (' + duracao(a.minutos) + ')'], ['Valor', dinheiro(a.preco)]];
    if (a.nome) linhas.push(['Nome', a.nome], ['Telefone', a.tel]);
    return el('table', { className: 'summary' }, el('tbody', {},
      ...linhas.map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, v)))));
  }

  const completo = () => [st.servico, st.pro, st.dia, st.hora, true, true][passo];

  function desenhar() {
    erro.textContent = '';
    $('#bkTitulo').textContent = vendoLista ? 'Meus agendamentos' : 'Agendar horário';
    $('#bkSteps').hidden = rodape.hidden = vendoLista;
    if (vendoLista) return desenharLista();
    $('#bkSteps').replaceChildren(...ETAPAS.map((t, i) => {
      const li = el('li', { className: i <= passo ? 'on' : '' }, el('span', {}, t));
      if (i === passo) li.setAttribute('aria-current', 'step');
      return li;
    }));
    corpo.replaceChildren(...telas[passo]().filter(Boolean));
    voltar.hidden = passo === 0 || passo === 5;
    avancar.textContent = passo === 4 ? 'Confirmar' : passo === 5 ? 'Concluir' : 'Continuar';
    avancar.disabled = !completo();
    $('#bkResumo').textContent = passo < 5
      ? [st.servico?.nome, st.pro?.nome, st.dia && dataBR(st.dia, { day: '2-digit', month: '2-digit' }), st.hora].filter(Boolean).join(' · ')
      : '';
  }

  function irPara(n) { passo = n; desenhar(); corpo.scrollTop = 0; corpo.tabIndex = -1; corpo.focus(); }

  async function confirmar() {
    const nome = (st.nome || '').trim(), digitos = (st.tel || '').replace(/\D/g, '');
    if (nome.length < 2) { erro.textContent = 'Informe seu nome.'; return; }
    if (!/^[1-9]{2}(9\d{8}|[2-8]\d{7})$/.test(digitos)) { erro.textContent = 'Informe um telefone válido com DDD.'; return; }
    avancar.disabled = true;
    avancar.textContent = 'Reservando...';
    try {
      // O banco confere o conflito de novo ao gravar: se outro cliente
      // pegou o horário segundos antes, esta reserva é recusada.
      const pix = C.pix || {};
      const sinal = pix.chave && st.servico.preco >= (pix.servicosAcimaDe || 200)
        ? Math.round(st.servico.preco * pix.percentual) / 100 : 0;
      const novo = await DB.criarReserva({ ...resumoAtual(), nome, tel: st.tel, sinal });
      DB.salvarMinhaReserva(novo);
      st.final = novo;
      await carregarOcupados();
      irPara(5);
    } catch (e) {
      if (e && e.message === 'HORARIO_OCUPADO') {
        await carregarOcupados();
        st.hora = null; irPara(3);
        erro.textContent = 'Esse horário acabou de ser reservado por outro cliente. Escolha outro.';
      } else if (e && e.message === 'SEM_ARMAZENAMENTO') {
        erro.textContent = 'Não foi possível salvar. Verifique se o navegador permite armazenamento.';
        desenhar();
      } else {
        erro.textContent = 'Não foi possível reservar agora. Verifique sua conexão e tente de novo.';
        desenhar();
      }
    }
  }

  async function desenharLista() {
    corpo.replaceChildren(el('p', {}, 'Carregando seus agendamentos...'));
    const hoje = iso(new Date());
    let usuario = null, lista = [];
    try {
      usuario = await DB.usuarioAtual();
      lista = (await DB.minhasReservas())
        .filter(a => a.data >= hoje && a.status !== 'cancelled')
        .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    } catch {
      corpo.replaceChildren(el('p', {},
        'Não foi possível carregar seus agendamentos. Verifique sua conexão.'));
      return;
    }
    const partes = [];
    if (!usuario) {
      partes.push(el('p', { className: 'note' },
        'Você não está logado: abaixo estão só as reservas feitas neste aparelho. ' +
        'Crie uma conta grátis para ver seus agendamentos em qualquer aparelho, ' +
        'com segurança.'),
        el('button', { type: 'button', className: 'btn btn-ghost',
          onclick: () => { dlg.close(); abrirAuth('cadastro'); } },
          'Criar conta / Entrar'));
    }
    if (lista.length) {
      partes.push(...lista.map(a => el('article', {}, tabela(a),
        el('button', { type: 'button', className: 'link', onclick: async ev => {
          ev.target.disabled = true;
          ev.target.textContent = 'Cancelando...';
          try {
            await DB.cancelarMinhaReserva(a);
            DB.removerMinhaReserva(a.id);
            desenhar();
          } catch {
            ev.target.disabled = false;
            ev.target.textContent = 'Cancelar este horário';
            erro.textContent = 'Não foi possível cancelar agora. Tente de novo.';
          }
        } }, 'Cancelar este horário'))));
    } else {
      partes.push(el('p', {}, usuario
        ? 'Você ainda não tem agendamentos futuros nesta conta.'
        : 'Nenhum agendamento futuro neste aparelho.'));
    }
    corpo.replaceChildren(...partes);
  }

  async function abrir(servicoId, proId) {
    vendoLista = false;
    st = { servico: C.servicos.find(s => s.id === servicoId), pro: C.profissionais.find(p => p.id === proId), agora: resumoAtual };
    const usuario = await DB.usuarioAtual().catch(() => null);
    if (usuario) { st.nome = usuario.nome || ''; st.tel = usuario.telefone || ''; }
    passo = st.servico ? 1 : 0;
    desenhar(); dlg.showModal();
    if (st.pro) carregarOcupados();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-agendar]');
    if (b) abrir(b.dataset.agendar, b.dataset.pro);
    if (e.target.closest('[data-meus]')) { if (authDlg.open) authDlg.close(); vendoLista = true; desenhar(); if (!dlg.open) dlg.showModal(); }
  });
  dlg.querySelector('[data-fechar]').addEventListener('click', () => dlg.close());
  voltar.addEventListener('click', () => irPara(passo - 1));
  avancar.addEventListener('click', () => {
    if (passo === 4) confirmar();
    else if (passo === 5) dlg.close();
    else if (completo()) irPara(passo + 1);
  });

  /* ---------- conta do cliente ---------- */
  const authDlg = $('#auth');
  let authModo = 'entrar';

  async function atualizarBotaoConta() {
    const usuario = await DB.usuarioAtual().catch(() => null);
    const btn = $('#contaBtn');
    if (btn) btn.textContent = usuario
      ? 'Olá, ' + (usuario.nome || usuario.email).split(' ')[0]
      : 'Entrar';
    return usuario;
  }

  async function abrirAuth(modo) {
    authModo = modo || 'entrar';
    const usuario = await atualizarBotaoConta();
    $('#authErro').textContent = '';
    $('#authOk').textContent = '';
    $('#authLogado').hidden = !usuario;
    $('#authForm').hidden = Boolean(usuario);
    if (usuario) {
      $('#authSaudacao').textContent =
        `Você está logado como ${usuario.nome || usuario.email}.`;
    } else {
      desenharAuthForm();
    }
    if (!authDlg.open) authDlg.showModal();
  }

  function desenharAuthForm() {
    const cadastro = authModo === 'cadastro';
    $('#authTitulo').textContent = cadastro ? 'Criar conta' : 'Minha conta';
    $('#authIntro').textContent = cadastro
      ? 'Crie sua conta grátis para acompanhar e cancelar seus agendamentos com segurança.'
      : 'Entre para ver e cancelar seus agendamentos em qualquer aparelho.';
    $('#authCampoNome').hidden = !cadastro;
    $('#authCampoNiver').hidden = !cadastro;
    $('#authCampoTel').hidden = !cadastro;
    $('#authSubmit').textContent = cadastro ? 'Criar conta' : 'Entrar';
    $('#authTrocaTexto').textContent = cadastro
      ? 'Já tem conta?' : 'Ainda não tem conta?';
    $('#authTroca').textContent = cadastro ? 'Entrar' : 'Criar conta grátis';
    $('#authForm input[name=senha]').autocomplete = cadastro ? 'new-password' : 'current-password';
  }

  $('#contaBtn')?.addEventListener('click', () => abrirAuth('entrar'));
  authDlg.querySelector('[data-auth-fechar]')
    .addEventListener('click', () => authDlg.close());
  $('#authTroca').addEventListener('click', () => {
    authModo = authModo === 'cadastro' ? 'entrar' : 'cadastro';
    $('#authErro').textContent = '';
    $('#authOk').textContent = '';
    desenharAuthForm();
  });
  $('#authSair').addEventListener('click', async () => {
    await DB.sair();
    await atualizarBotaoConta();
    authDlg.close();
  });
  $('#authForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target;
    const email = f.querySelector('[name=email]').value.trim();
    const senha = f.querySelector('[name=senha]').value;
    $('#authErro').textContent = '';
    $('#authOk').textContent = '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      $('#authErro').textContent = 'Informe um e-mail válido.';
      return;
    }
    if (senha.length < 6) {
      $('#authErro').textContent = 'A senha precisa ter pelo menos 6 caracteres.';
      return;
    }
    $('#authSubmit').disabled = true;
    try {
      if (authModo === 'cadastro') {
        const nome = f.querySelector('[name=nome]').value.trim();
        const telefone = f.querySelector('[name=telefone]').value.trim();
        if (nome.length < 2) throw new Error('NOME_INVALIDO');
        const aniversario = f.querySelector('[name=aniversario]').value;
        const r = await DB.cadastrar({ nome, email, telefone, senha, aniversario });
        if (r.precisaConfirmar) {
          $('#authOk').textContent =
            'Conta criada! Enviamos um link de confirmação para o seu e-mail. ' +
            'Clique nele e depois entre aqui com sua senha.';
          authModo = 'entrar';
          desenharAuthForm();
          return;
        }
      } else {
        await DB.entrar(email, senha);
      }
      await atualizarBotaoConta();
      authDlg.close();
      // Já abre os agendamentos da conta recém-logada
      vendoLista = true;
      desenhar();
      if (!dlg.open) dlg.showModal();
    } catch (e) {
      $('#authErro').textContent =
        e.message === 'EMAIL_EM_USO' ? 'Este e-mail já tem conta. Toque em Entrar.' :
        e.message === 'LOGIN_INVALIDO' ? 'E-mail ou senha incorretos.' :
        e.message === 'NOME_INVALIDO' ? 'Informe seu nome.' :
        'Não foi possível concluir agora. Verifique sua conexão e tente de novo.';
    } finally {
      $('#authSubmit').disabled = false;
    }
  });
  atualizarBotaoConta();

  // No modo demonstração, atualiza se outra aba fizer uma reserva
  window.addEventListener('storage', e =>
    (e.key === DB.chaves.reservas || e.key === DB.chaves.bloqueios) &&
    dlg.open && passo >= 2 && passo <= 3 && carregarOcupados());
})();
