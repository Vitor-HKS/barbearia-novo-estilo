/* App instalável (PWA): guarda a estrutura do site para abrir rápido.
   Agendamentos sempre buscam dados novos da rede. */
const CACHE = 'novo-estilo-v1';
const ARQUIVOS = ['./', 'index.html', 'css/style.css', 'js/config.js',
  'js/db.js', 'js/main.js', 'js/booking.js', 'assets/icons/logo.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks =>
    Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('supabase')) return;
  e.respondWith(fetch(e.request)
    .then(resp => {
      const copia = resp.clone();
      caches.open(CACHE).then(c => c.put(e.request, copia));
      return resp;
    })
    .catch(() => caches.match(e.request)));
});
