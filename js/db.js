/* =========================================================
   CAMADA DE DADOS
   - Com Supabase configurado em config.js: reservas compartilhadas
     entre todos os clientes + admin com login de verdade.
   - Sem Supabase: modo demonstração local (localStorage), só para
     testar no mesmo navegador. NÃO é seguro nem compartilhado.
   ========================================================= */
(() => {
  const C = window.CONFIG;
  const cfg = C.supabase || {};
  const configurado = Boolean(cfg.url && cfg.anonKey && window.supabase);
  const client = configurado ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;

  const CHAVE_RESERVAS = 'novoEstilo.agendamentos.v1';
  const CHAVE_BLOQUEIOS = 'novoEstilo.bloqueios.v1';
  const CHAVE_MINHAS = 'novoEstilo.minhasReservas.v1';
  const CHAVE_USUARIOS = 'novoEstilo.usuariosDemo.v1';
  const CHAVE_SESSAO = 'novoEstilo.sessaoDemo.v1';
  const CHAVE_ESPERA = 'novoEstilo.listaEspera.v1';
  const CHAVE_VALES = 'novoEstilo.valesPresente.v1';

  const lerLocal = chave => {
    try {
      const v = JSON.parse(localStorage.getItem(chave) || '[]');
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  };
  const gravarLocal = (chave, lista) => {
    try { localStorage.setItem(chave, JSON.stringify(lista)); return true; }
    catch { return false; }
  };
  const lerObjeto = chave => {
    try { return JSON.parse(localStorage.getItem(chave) || 'null'); }
    catch { return null; }
  };
  async function hashSenha(senha) {
    // Só para a demonstração local não guardar a senha em texto puro.
    // No Supabase, quem cuida da senha é o Supabase Auth.
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(senha));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0;
    for (const c of senha) h = ((h << 5) - h + c.charCodeAt(0)) | 0;
    return 'h' + h;
  }
  const emMin = h => { const [a, b] = String(h).slice(0, 5).split(':').map(Number); return a * 60 + b; };
  const emHora = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  window.DB = {
    modo: configurado ? 'supabase' : 'demo',
    client,
    chaves: { reservas: CHAVE_RESERVAS, bloqueios: CHAVE_BLOQUEIOS, minhas: CHAVE_MINHAS, espera: CHAVE_ESPERA, vales: CHAVE_VALES },
    lerLocal,
    gravarLocal,

    /* Horários ocupados (reservas + bloqueios) de um profissional
       entre duas datas. Retorna [{data, hora, minutos}] sem dados
       pessoais de nenhum cliente. */
    async ocupados(proId, de, ate) {
      if (!configurado) {
        const reservas = lerLocal(CHAVE_RESERVAS)
          .filter(a => a.proId === proId && a.data >= de && a.data <= ate && a.status !== 'cancelled')
          .map(a => ({ data: a.data, hora: a.hora, minutos: a.minutos }));
        const bloqueios = lerLocal(CHAVE_BLOQUEIOS)
          .filter(b => b.proId === proId && b.data >= de && b.data <= ate)
          .map(b => ({ data: b.data, hora: b.inicio, minutos: emMin(b.fim) - emMin(b.inicio) }));
        return [...reservas, ...bloqueios];
      }
      const { data, error } = await client.rpc('get_unavailable', {
        p_professional_id: proId, p_from: de, p_to: ate
      });
      if (error) throw error;
      return (data || []).map(r => ({
        data: r.booking_date,
        hora: String(r.start_time).slice(0, 5),
        minutos: emMin(r.end_time) - emMin(r.start_time)
      }));
    },

    /* Cria a reserva. No Supabase, a função no banco confere o
       conflito de novo na hora de gravar: se dois clientes tentarem
       o mesmo horário, só o primeiro consegue. */
    async criarReserva(r) {
      if (!configurado) {
        const lista = lerLocal(CHAVE_RESERVAS);
        const conflito = lista.some(a => a.proId === r.proId && a.data === r.data && a.status !== 'cancelled' &&
          emMin(r.hora) < emMin(a.hora) + a.minutos && emMin(a.hora) < emMin(r.hora) + r.minutos);
        const bloqueio = lerLocal(CHAVE_BLOQUEIOS).some(b => b.proId === r.proId && b.data === r.data &&
          emMin(r.hora) < emMin(b.fim) && emMin(b.inicio) < emMin(r.hora) + r.minutos);
        if (conflito || bloqueio) throw new Error('HORARIO_OCUPADO');
        const sessao = lerObjeto(CHAVE_SESSAO);
        const novo = { ...r, status: 'confirmed',
          clienteEmail: sessao ? sessao.email : null,
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
        if (!gravarLocal(CHAVE_RESERVAS, [...lista, novo])) throw new Error('SEM_ARMAZENAMENTO');
        return novo;
      }
      const { data, error } = await client.rpc('create_booking', {
        p_professional_id: r.proId,
        p_professional_name: r.pro,
        p_service_id: r.servicoId,
        p_service_name: r.servico,
        p_price: r.preco,
        p_duration_minutes: r.minutos,
        p_booking_date: r.data,
        p_start_time: r.hora,
        p_customer_name: r.nome,
        p_customer_phone: r.tel.replace(/\D/g, ''),
        p_deposit_amount: r.sinal || 0
      });
      if (error) {
        if (/HORARIO_OCUPADO|exclusion|overlap/i.test(error.message || '')) throw new Error('HORARIO_OCUPADO');
        throw error;
      }
      return { ...r, status: 'confirmed', id: data };
    },

    async cancelarMinhaReserva(reserva) {
      if (!configurado) {
        gravarLocal(CHAVE_RESERVAS, lerLocal(CHAVE_RESERVAS).filter(a => a.id !== reserva.id));
        return;
      }
      const { error } = await client.rpc('cancel_booking', {
        p_id: reserva.id,
        p_phone: String(reserva.tel || '').replace(/\D/g, '')
      });
      if (error) throw error;
    },

    /* ---------- conta do cliente ----------
       Com Supabase: login de verdade (e-mail e senha), sessão
       mantida no aparelho e reservas ligadas à conta no banco.
       Na demonstração: conta guardada só neste navegador. */
    async usuarioAtual() {
      if (!configurado) {
        const sessao = lerObjeto(CHAVE_SESSAO);
        if (!sessao) return null;
        const u = lerLocal(CHAVE_USUARIOS).find(x => x.email === sessao.email);
        return u ? { id: u.email, email: u.email, nome: u.nome, telefone: u.telefone, aniversario: u.aniversario || '' } : null;
      }
      const { data } = await client.auth.getSession();
      const user = data.session && data.session.user;
      if (!user) return null;
      const meta = user.user_metadata || {};
      return { id: user.id, email: user.email,
               nome: meta.nome || '', telefone: meta.telefone || '', aniversario: meta.aniversario || '' };
    },

    async cadastrar({ nome, email, telefone, senha, aniversario }) {
      email = email.trim().toLowerCase();
      if (!configurado) {
        const usuarios = lerLocal(CHAVE_USUARIOS);
        if (usuarios.some(u => u.email === email)) throw new Error('EMAIL_EM_USO');
        usuarios.push({ nome, email, telefone, aniversario: aniversario || '', senhaHash: await hashSenha(senha) });
        gravarLocal(CHAVE_USUARIOS, usuarios);
        gravarLocal(CHAVE_SESSAO, { email });
        return { precisaConfirmar: false };
      }
      const { data, error } = await client.auth.signUp({
        email, password: senha,
        options: { data: { nome, telefone, aniversario: aniversario || '' } }
      });
      if (error) {
        if (/already|registered|exists/i.test(error.message || '')) throw new Error('EMAIL_EM_USO');
        throw error;
      }
      // Se a confirmação por e-mail estiver ligada no Supabase,
      // a sessão só começa depois que o cliente clicar no link.
      return { precisaConfirmar: !data.session };
    },

    async entrar(email, senha) {
      email = email.trim().toLowerCase();
      if (!configurado) {
        const u = lerLocal(CHAVE_USUARIOS).find(x => x.email === email);
        if (!u || u.senhaHash !== await hashSenha(senha)) throw new Error('LOGIN_INVALIDO');
        gravarLocal(CHAVE_SESSAO, { email });
        return;
      }
      const { error } = await client.auth.signInWithPassword({ email, password: senha });
      if (error) throw new Error('LOGIN_INVALIDO');
    },

    async sair() {
      if (!configurado) { localStorage.removeItem(CHAVE_SESSAO); return; }
      await client.auth.signOut();
    },

    /* Reservas do cliente logado, vindas da conta (qualquer aparelho).
       Sem login, devolve só as reservas feitas neste aparelho. */
    async minhasReservas() {
      const usuario = await this.usuarioAtual();
      if (!configurado) {
        if (usuario) {
          return lerLocal(CHAVE_RESERVAS).filter(a => a.clienteEmail === usuario.email);
        }
        return lerLocal(CHAVE_MINHAS);
      }
      if (!usuario) return lerLocal(CHAVE_MINHAS);
      const { data, error } = await client.from('bookings').select('*')
        .eq('customer_user_id', usuario.id)
        .order('booking_date').order('start_time');
      if (error) throw error;
      return (data || []).map(x => ({
        id: x.id, proId: x.professional_id, pro: x.professional_name,
        servico: x.service_name, preco: x.price, minutos: x.duration_minutes,
        data: x.booking_date, hora: String(x.start_time).slice(0, 5),
        nome: x.customer_name, tel: x.customer_phone, status: x.status
      }));
    },
    salvarMinhaReserva(r) { gravarLocal(CHAVE_MINHAS, [...lerLocal(CHAVE_MINHAS), r]); },
    removerMinhaReserva(id) { gravarLocal(CHAVE_MINHAS, lerLocal(CHAVE_MINHAS).filter(a => a.id !== id)); },

    /* Lista de espera: cliente entra na fila de um dia lotado. */
    async entrarListaEspera(item) {
      if (!configurado) {
        const lista = lerLocal(CHAVE_ESPERA);
        lista.push({ ...item, id: Date.now().toString(36), status: 'waiting' });
        gravarLocal(CHAVE_ESPERA, lista);
        return;
      }
      const { error } = await client.rpc('join_waitlist', {
        p_professional_id: item.proId, p_service_name: item.servico,
        p_wanted_date: item.data, p_customer_name: item.nome,
        p_customer_phone: item.tel.replace(/\D/g, '')
      });
      if (error) throw error;
    },

    /* Vale-presente: gera código único (admin) */
    async gerarValePresente(valor) {
      const codigo = 'NE-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      if (!configurado) {
        const lista = lerLocal(CHAVE_VALES);
        lista.push({ codigo, valor, status: 'active' });
        gravarLocal(CHAVE_VALES, lista);
        return codigo;
      }
      const { error } = await client.from('gift_cards')
        .insert({ code: codigo, amount: valor });
      if (error) throw error;
      return codigo;
    },

    emMin,
    emHora
  };
})();
