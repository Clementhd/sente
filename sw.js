// Mode hors connexion : l'outil lui-même et les cartes déjà vues.
const APP = 'app-1', TILES = 'cartes-1', MAX = 3000;
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'icons/logo.svg', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/geist.woff2', ...['core', 'net', 'services', 'loops', 'qrcode', 'share', 'sheet', 'app', 'boot'].map(f => `js/${f}.js`)];
const MAPS = /^https:\/\/(data\.geopf\.fr\/wmts|tile\.waymarkedtrails\.org|[abc]\.tile\.opentopomap\.org)/;
addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== APP && k !== TILES).map(k => caches.delete(k)))).then(() => clients.claim())));

// L'outil : toujours la dernière version en ligne, la copie gardée si le réseau ne répond pas
async function shell(r) {
  const c = await caches.open(APP), key = r.mode === 'navigate' ? './' : r;
  try {
    const f = await fetch(r, { cache: 'no-cache', ...(r.mode === 'navigate' ? {} : { signal: AbortSignal.timeout(6000) }) });
    if (f.ok) c.put(key, f.clone());
    return f;
  } catch (e) { const k = await c.match(key); if (k) return k; throw e; }
}
// Les cartes : la copie d'abord. On ne garde que les réponses lisibles, les autres gonflent le stockage.
let n = 0;
async function tile(r) {
  const c = await caches.open(TILES), k = await c.match(r.url);
  if (k) return k;
  let f; try { f = await fetch(r.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(r); }
  if (f.ok) { c.put(r.url, f.clone()).catch(() => {}); if (++n % 100 === 0) trim(c); }
  return f;
}
async function trim(c) { const l = await c.keys(); for (const k of l.slice(0, Math.max(0, l.length - MAX))) await c.delete(k); }
addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  if (MAPS.test(r.url)) e.respondWith(tile(r));
  else if (r.url.startsWith(registration.scope)) e.respondWith(shell(r));
});
