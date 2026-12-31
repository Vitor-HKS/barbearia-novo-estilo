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

  // Menu mobile
  const btn = $('.menu-btn'), menu = $('#menu');
  const abrir = v => { menu.classList.toggle('open', v); btn.setAttribute('aria-expanded', v); };
  btn.addEventListener('click', () => abrir(!menu.classList.contains('open')));
  menu.addEventListener('click', e => e.target.closest('a') && abrir(false));
  document.addEventListener('keydown', e => e.key === 'Escape' && abrir(false));

  // Galeria ampliada
  const box = $('#lightbox');
  $('#gallery').addEventListener('click', e => {
    const img = e.target.closest('button')?.querySelector('img');
    if (!img) return;
    Object.assign(box.querySelector('img'), { src: img.src, alt: img.alt });
    box.showModal();
  });
  box.addEventListener('click', e => (e.target === box || e.target.closest('[data-fechar]')) && box.close());

  // Animação ao rolar
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    document.querySelectorAll('.reveal').forEach(n => io.observe(n));
  } else document.querySelectorAll('.reveal').forEach(n => n.classList.add('in'));
})();
