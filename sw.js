// Service worker: roda por trás do site e permite instalar o Espadilha como aplicativo.
// Ele NÃO guarda as páginas dos jogos, para todo mundo receber a versão nova assim que ela é publicada.
// A única coisa guardada é o aviso de "sem internet", porque as fichas ficam no banco e o jogo precisa de conexão.
const CAIXA = 'espadilha-1'; // mude o número se alterar sem-internet.html
const AVISO = 'sem-internet.html';

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CAIXA).then((caixa) => caixa.add(new Request(AVISO, { cache: 'reload' }))));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((nome) => nome.startsWith('espadilha-') && nome !== CAIXA).map((nome) => caches.delete(nome)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evento) => {
  if (evento.request.mode !== 'navigate') return; // só cuida da abertura de páginas
  evento.respondWith(fetch(evento.request).catch(() => caches.match(AVISO)));
});
