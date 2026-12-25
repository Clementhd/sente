// Mode hors connexion : l'outil lui-même et les cartes déjà vues.
const APP = 'sente-55eaa3478c', TILES = 'cartes-1', MAX = 3000;
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'icons/logo.svg', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/geist.woff2', ...['core', 'net', 'services', 'loops', 'qrcode', 'share', 'sheet', 'app', 'boot'].map(f => `js/${f}.js`)];
const MAPS = /^https:\/\/(data\.geopf\.fr\/wmts|tile\.waymarkedtrails\.org|[abc]\.tile\.opentopomap\.org)/;
addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// La nouvelle version attend que l'outil soit fermé, ou que la page demande à la charger : jamais au milieu d'une ouverture
addEventListener('message', e => { if (e.data === 'charger') skipWaiting(); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== APP && k !== TILES).map(k => caches.delete(k)))).then(() => clients.claim())));

// L'outil s'ouvre depuis la copie gardée, sans attendre le réseau. Une nouvelle version change APP (voir outils/version.py) :
// elle se télécharge en entier à côté, puis remplace l'ancienne d'un coup.
const app = caches.open(APP), maps = caches.open(TILES);
async function shell(r) {
  const c = await app, k = await c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true });
  return k || fetch(r);
}
// Les cartes : la copie d'abord. On ne garde que les réponses lisibles, les autres gonflent le stockage.
let n = 0;
async function tile(e) {
  const c = await maps, u = e.request.url, k = await c.match(u);
  if (k) return k;
  let f; try { f = await fetch(u, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(e.request); }
  if (f.ok) { e.waitUntil(c.put(u, f.clone()).catch(() => {})); if (++n % 200 === 0) e.waitUntil(trim(c)); }
  return f;
}
async function trim(c) { const l = await c.keys(); await Promise.all(l.slice(0, Math.max(0, l.length - MAX)).map(k => c.delete(k))); }
addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  if (MAPS.test(r.url)) e.respondWith(tile(e));
  else if (r.url.startsWith(registration.scope)) e.respondWith(shell(r));
});
