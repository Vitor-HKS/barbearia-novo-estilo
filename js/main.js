(() => {
  const C = window.CONFIG;
  const $ = s => document.querySelector(s);

  // Utilitários compartilhados com booking.js
  window.UT = {
    el(tag, props = {}, ...filhos) {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
      n.append(...filhos.filter(f => f != null));
      return n;
    },
    dinheiro: v => 'R$ ' + v,
    duracao: m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '')
  };
  const { el, dinheiro, duracao } = window.UT;

  $('#listaServicos').append(...C.servicos.map(s => el('li', { className: 'service reveal' },
    el('h3', {}, s.nome), el('p', {}, s.desc),
    el('footer', {},
      el('span', { className: 'price' }, dinheiro(s.preco)),
      el('span', { className: 'dur' }, duracao(s.minutos)),
      el('button', { className: 'btn btn-sm', type: 'button', 'data-agendar': s.id, 'aria-label': 'Reservar ' + s.nome }, 'Reservar')))));

  $('#listaEquipe').append(...C.profissionais.map(p => el('li', { className: 'reveal' },
    el('img', { src: p.foto, alt: p.nome, loading: 'lazy' }),
    el('h3', {}, p.nome), el('p', {}, p.funcao),
    el('button', { className: 'btn btn-ghost btn-sm', type: 'button', 'data-agendar': '', 'data-pro': p.id }, 'Agendar com ' + p.nome))));

  $('#listaAvaliacoes').append(...(C.avaliacoes.length
    ? C.avaliacoes.map(a => el('li', {},
        el('p', { className: 'stars', role: 'img', 'aria-label': a.nota + ' de 5 estrelas' }, '★'.repeat(a.nota)),
        el('p', {}, a.texto), el('small', {}, a.nome + (a.data ? ' · ' + a.data : ''))))
    : [el('li', {}, 'Nota ' + C.nota + ' em ' + C.totalAvaliacoes + ' avaliações. Os comentários dos clientes serão publicados aqui em breve.')]));

  const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const hoje = new Date().getDay();
  $('#listaHorarios').append(...[1, 2, 3, 4, 5, 6, 0].map(d => el('tr', { className: d === hoje ? 'hoje' : '' },
    el('th', { scope: 'row' }, dias[d] + (d === hoje ? ' (hoje)' : '')),
    el('td', {}, C.horarios[d] ? C.horarios[d].join(' – ') : 'Fechado'))));
  $('#avisoHorarios').hidden = C.horariosConfirmados;

  if (C.whatsapp) Object.assign($('#linkWhats'), { href: 'https://wa.me/' + C.whatsapp, hidden: false });
  if (C.instagram) Object.assign($('#linkInsta'), { href: C.instagram, hidden: false });
  $('#ano').textContent = new Date().getFullYear();


  /* Pacotes, promoção, Google e app instalável */
  if ($('#listaPacotes') && C.pacotes) {
    $('#listaPacotes').append(...C.pacotes.map(pac => el('li', { className: 'service' },
      el('div', {}, el('h3', {}, pac.nome), el('p', {}, pac.detalhe)),
      el('div', { className: 'service-side' },
        el('strong', {}, dinheiro(pac.preco)),
        C.whatsapp
          ? el('a', { className: 'btn btn-ghost btn-sm', target: '_blank', rel: 'noopener',
              href: 'https://wa.me/' + C.whatsapp + '?text=' +
                encodeURIComponent('Olá! Quero o ' + pac.nome + ' (' + dinheiro(pac.preco) + ').') },
              'Quero esse')
          : el('span', { className: 'note' }, 'Peça na barbearia')))));
  }
  if (C.promocao) { $('#faixaPromo').textContent = C.promocao; $('#faixaPromo').hidden = false; }
  if (C.googlePerfil) Object.assign($('#linkGoogle'), { href: C.googlePerfil, hidden: false });

  // Fidelidade: mostra o progresso de quem está logado
  (async () => {
    const usuario = await window.DB?.usuarioAtual().catch(() => null);
    if (!usuario || !C.fidelidade) return;
    const visitas = (await window.DB.minhasReservas().catch(() => []))
      .filter(a => a.status === 'completed').length;
    const meta = C.fidelidade.visitasParaPremio;
    const faltam = meta - (visitas % meta || meta);
    $('#fidelidadeInfo').textContent = visitas
      ? `Você já tem ${visitas} visita(s) registrada(s). Faltam ${faltam} para ganhar ${C.fidelidade.premio}.`
      : `Entre na sua conta e acumule visitas: a cada ${meta}, você ganha ${C.fidelidade.premio}.`;
  })();

  // PWA: instalar como aplicativo
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let promptInstalar = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptInstalar = e;
    $('#instalarApp').hidden = false;
  });
  $('#instalarApp')?.addEventListener('click', async () => {
    if (!promptInstalar) return;
    promptInstalar.prompt();
    await promptInstalar.userChoice;
    promptInstalar = null;
    $('#instalarApp').hidden = true;
  });

  // Menu mobile
  const btn = $('.menu-btn'), menu = $('#menu');
  const abrir = v => { menu.classList.toggle('open', v); btn.setAttribute('aria-expanded', v); };
  btn.addEventListener('click', () => abrir(!menu.classList.contains('open')));
  menu.addEventListener('click', e => e.target.closest('a') && abrir(false));
  document.addEventListener('keydown', e => e.key === 'Escape' && abrir(false));

  // Galeria ampliada com navegação entre fotos
  const box = $('#lightbox');
  const fotos = [...document.querySelectorAll('#gallery button img')];
  let fotoAtual = 0;
  const mostrarFoto = i => {
    fotoAtual = (i + fotos.length) % fotos.length;
    const img = fotos[fotoAtual];
    Object.assign(box.querySelector('img'), { src: img.src, alt: img.alt });
    box.querySelector('[data-legenda]').textContent = img.alt;
    box.querySelector('[data-contador]').textContent = (fotoAtual + 1) + ' / ' + fotos.length;
  };
  $('#gallery').addEventListener('click', e => {
    const img = e.target.closest('button')?.querySelector('img');
    if (!img) return;
    mostrarFoto(fotos.indexOf(img));
    box.showModal();
  });
  box.querySelector('[data-anterior]').addEventListener('click', () => mostrarFoto(fotoAtual - 1));
  box.querySelector('[data-proxima]').addEventListener('click', () => mostrarFoto(fotoAtual + 1));
  box.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') mostrarFoto(fotoAtual - 1);
    if (e.key === 'ArrowRight') mostrarFoto(fotoAtual + 1);
  });
  let toqueX = null;
  box.addEventListener('touchstart', e => { toqueX = e.changedTouches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', e => {
    if (toqueX === null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 40) mostrarFoto(fotoAtual + (dx < 0 ? 1 : -1));
    toqueX = null;
  }, { passive: true });
  box.addEventListener('click', e => (e.target === box || e.target.closest('[data-fechar]')) && box.close());

  // Animação ao rolar
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    document.querySelectorAll('.reveal').forEach(n => io.observe(n));
  } else document.querySelectorAll('.reveal').forEach(n => n.classList.add('in'));
})();
