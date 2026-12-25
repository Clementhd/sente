// Application : état du tracé, carte, panneaux, commandes. Lancée par boot.js quand les tracés enregistrés sont lus.
window.startApp = kept => {
'use strict';
const $ = id => document.getElementById(id);
const nf = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const km = (m, d = 1) => nf(m / 1000, d) + ' km';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plural = (n, w) => `${nf(n)} ${w}${n > 1 ? 's' : ''}`;
const store = Net.store;
// Au doigt, on « touche » ; à la souris, on « clique »
const touch = matchMedia('(pointer:coarse)').matches, tap = touch ? 'Touche' : 'Clique sur';
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const SVG = 'http://www.w3.org/2000/svg';
const icon = n => { const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + n); s.append(u); return s; };
// Crée un élément : el('button', {class:'g', onclick:f, 'aria-label':'…'}, 'texte', autreElement)
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k.startsWith('on')) e[k] = props[k];
    else if (k in e && k !== 'list' && typeof props[k] !== 'string') e[k] = props[k];
    else if (props[k] != null) e.setAttribute(k, props[k]);
  }
  e.append(...kids.filter(x => x != null && x !== ''));
  return e;
}
const radio = name => document.querySelector(`[name=${name}]:checked`).value;
const setRadio = (name, v) => { const e = document.querySelector(`[name=${name}][value="${v}"]`); if (e) e.checked = true; };

/* ---------- Thème ---------- */
const root = document.documentElement, probe = el('i', { hidden: true }), T = {};
document.body.append(probe);
// Couleurs du thème courant, lues dans le CSS pour le dessin du profil
function theme() {
  for (const k of ['ink', 'soft', 'line', 'raise']) { probe.style.color = `var(--${k})`; T[k] = getComputedStyle(probe).color; }
  root.classList.toggle('dark', +T.raise.match(/\d+/)[0] < 128);
}
{ const t = store.get('theme', 'auto'); if (t !== 'auto') root.dataset.theme = t; }
theme();

/* ---------- Carte ---------- */
const COL = { '-2': '#1f5fa8', '-1': '#5a9bd4', 0: '#3f8f5f', 1: '#e0a800', 2: '#e2661a', 3: '#a3142f' };
const SLOPE = [[-2, 'Descente raide'], [-1, 'Descente'], [0, 'Roulant'], [1, '4 à 10 %'], [2, '10 à 20 %'], [3, 'Plus de 20 %']];
const SOIL = [['Inconnu', '#a3a8b0'], ['Revêtu', '#5b6472'], ['Chemin', '#d0902a'], ['Sentier', '#2f8f5b']];
const LINE = '#1c2320', FLUO = '#dcff4a', INK = '#171717';
const start = store.get('view', { c: [48.8566, 2.3522], z: 12 });
const phone = Sheet.phone.matches;
const map = L.map('map', { zoomControl: false, doubleClickZoom: false, fadeAnimation: !phone }).setView(start.c, start.z);
L.control.zoom({ position: 'bottomright', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map);
map.attributionControl.setPrefix('Itinéraires BRouter, données OpenStreetMap');
// Sur téléphone, les cartes se chargent pendant le geste et sans fondu : le fondu recalcule chaque image une à une
const tiles = (url, o) => L.tileLayer(url, { maxZoom: 19, updateWhenIdle: false, updateInterval: phone ? 120 : 200, keepBuffer: phone ? 3 : 2, ...o });
const wmts = (layer, format, o) => tiles(`${Svc.IGN}/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/${format}`, { attribution: '© IGN', ...o });
const bases = {
  'Plan IGN': wmts('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png', { key: 'plan' }),
  'Photo aérienne': wmts('ORTHOIMAGERY.ORTHOPHOTOS', 'jpeg', { key: 'photo' }),
  'OpenTopoMap (monde)': tiles('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { key: 'topo', maxNativeZoom: 17, attribution: '© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)' }),
};
const overs = {
  'Sentiers balisés (GR, PR)': tiles('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', { minZoom: 13, // vus de loin, ils couvrent toute la carte
    key: 'balises', maxNativeZoom: 18, opacity: .8, attribution: '© Waymarked Trails' }),
  'Pentes de plus de 30°': wmts('GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN', 'png', { key: 'pentes', maxNativeZoom: 17, opacity: .5 }),
};
store.get('overs', phone ? [] : ['Sentiers balisés (GR, PR)']).forEach(n => overs[n] && overs[n].addTo(map));
{
  const row = (type, label, on, f) => el('label', { class: 'row sw' }, el('span', {}, label), el('input', { type, name: type === 'radio' ? 'base' : 'calque', role: type === 'checkbox' ? 'switch' : null, checked: on, onchange: e => f(e.target.checked) }));
  const cur = bases[store.get('base', '')] ? store.get('base', '') : 'Plan IGN';
  $('lb').append(...Object.keys(bases).map(n => row('radio', n, n === cur, () => { Object.values(bases).forEach(b => b.remove()); bases[n].addTo(map).bringToBack(); store.set('base', n); })));
  $('lo').append(...Object.keys(overs).map(n => row('checkbox', n, map.hasLayer(overs[n]), on => { on ? overs[n].addTo(map) : overs[n].remove(); store.set('overs', Object.keys(overs).filter(k => map.hasLayer(overs[k]))); })));
}
map.on('moveend', () => store.set('view', { c: map.getCenter(), z: map.getZoom() }));
let tilesOk = 0, tilesKo = 0;
const offline = () => !tilesOk && tilesKo > 3;
Object.values(bases).forEach(b => b.on('tileload', () => { if (!tilesOk++) status(); }).on('tileerror', () => { if (++tilesKo === 4) status(); }));

const layer = () => L.layerGroup().addTo(map);
const libL = layer(), lines = layer(), kms = layer(), sugL = layer(), poiL = layer(), marks = layer();
const cursor = L.circleMarker([0, 0], { radius: 7, color: '#fff', weight: 3, fillColor: INK, fillOpacity: 1, interactive: false });
// Marges qui évitent la barre d'outils et le profil posés sur la carte
const under = () => Sheet.phone.matches ? Sheet.height : $('profw').hidden ? 0 : $('profw').offsetHeight;
const pads = () => Sheet.phone.matches ? { paddingTopLeft: [28, 40], paddingBottomRight: [28, under() + 84], maxZoom: 17 } : { paddingTopLeft: [48, 64], paddingBottomRight: [64, under() + 92], maxZoom: 17 };
// Leaflet ignore un cadrage demandé pendant un zoom : on garde le dernier et on le joue à la fin
let zooming = false, nextFit = null;
map.on('zoomanim', () => { zooming = true; }).on('zoomend', () => { zooming = false; const b = nextFit; nextFit = null; if (b) setTimeout(() => frame(b)); });
const frame = b => { if (zooming) nextFit = b; else map.fitBounds(b, pads()); };
const fitTo = latlngs => latlngs.length > 1 && frame(L.latLngBounds(latlngs));

/* ---------- État du tracé ---------- */
// st = {wps:[{x,y,name?,type?}], segs:[{id,mode,status,ele,coords:[[lng,lat,alt,sol]]}]} ; segs[i] relie wps[i] à wps[i+1]
const TITLE = 'Nouveau tracé';
let st = { wps: [], segs: [] }, past = [], future = [], id = uid(), dirty = false, named = false;
let pts = [], an = Core.analyse([]);
const mode = () => radio('mode');
const prefs = () => ({ tech: $('tech').value, flat: $('flat').checked, short: $('short').checked });

function commit(next, { annotate = false } = {}) {
  if (!annotate) { closeLoops(); clearPois(); clearRange(); }
  past.push(st); if (past.length > 100) past.shift();
  future = []; st = next; dirty = true; sync();
  setView('edit'); if (next.segs.length) tab('route');
  refresh(); pump();
}
const seg = (a, b, m) => ({ id: uid(), mode: m, status: 'todo', ele: false, coords: [[a.x, a.y, null], [b.x, b.y, null]] });
const doneSeg = (coords, m) => ({ id: uid(), mode: m, status: 'done', ele: false, coords });
const reroute = (s, a, b) => seg(a, b, s.mode === 'import' ? mode() : s.mode);
const flip = s => ({ ...s, id: uid(), coords: s.coords.slice().reverse() });

// Un point posé très loin par erreur bloquerait les calculs
const tooFar = (a, b) => Core.dist([a.x, a.y], [b.x, b.y]) > 150000 && (say('Ce point est à plus de 150 km du tracé. Commence plutôt une nouvelle sortie.'), true);
function add(x, y, extra = {}) {
  const w = { x, y, ...extra }, n = st.wps.length;
  if (n && tooFar(st.wps[n - 1], w)) return;
  commit({ wps: [...st.wps, w], segs: n ? [...st.segs, seg(st.wps[n - 1], w, mode())] : [] });
}
function moveWp(i, x, y) {
  const W = st.wps.slice(), S = st.segs.slice();
  W[i] = { ...W[i], x, y };
  if (i > 0) S[i - 1] = reroute(S[i - 1], W[i - 1], W[i]);
  if (i < S.length) S[i] = reroute(S[i], W[i], W[i + 1]);
  commit({ wps: W, segs: S });
}
function insertWp(si, w) {
  if (tooFar(st.wps[si], w)) return;
  const W = st.wps.slice(), S = st.segs.slice(), o = S[si];
  W.splice(si + 1, 0, w); S.splice(si, 1, reroute(o, W[si], w), reroute(o, w, W[si + 2]));
  commit({ wps: W, segs: S });
}
function removeWp(i) {
  const W = st.wps.slice(), S = st.segs.slice(), last = W.length - 1;
  W.splice(i, 1);
  if (i === 0) S.shift(); else if (i === last) S.pop(); else S.splice(i - 1, 2, reroute(S[i], W[i - 1], W[i]));
  commit({ wps: W, segs: S });
}
const annotate = (i, patch) => commit({ wps: st.wps.map((w, k) => k === i ? { ...w, ...patch } : w), segs: st.segs }, { annotate: true });
// Nouvel ordre des étapes : les portions dont les deux bouts ne changent pas sont gardées
function reorder(W) {
  const known = new Map();
  st.segs.forEach((s, i) => { const m = known.get(st.wps[i]) || new Map(); m.set(st.wps[i + 1], s); known.set(st.wps[i], m); });
  const S = W.slice(1).map((b, i) => {
    const a = W[i], same = known.get(a) && known.get(a).get(b), back = known.get(b) && known.get(b).get(a);
    return same || (back && back.status === 'done' ? flip(back) : seg(a, b, mode()));
  });
  commit({ wps: W, segs: S });
}
// Ajoute une étape là où elle rallonge le moins le parcours
function addBest(p) {
  const W = st.wps, d = (a, b) => Core.dist([a.x, a.y], [b.x, b.y]);
  if (W.length < 2) return add(p.x, p.y, { name: p.name });
  let best = d(W[W.length - 1], p), at = -1;
  for (let i = 0; i < W.length - 1; i++) { const e = d(W[i], p) + d(p, W[i + 1]) - d(W[i], W[i + 1]); if (e < best) { best = e; at = i; } }
  at < 0 ? add(p.x, p.y, { name: p.name }) : insertWp(at, { x: p.x, y: p.y, name: p.name, type: p.type });
}
// Coupe une portion en deux à la distance d, sans rien recalculer. Rend le nouvel état et l'indice du point.
function split(s, d) {
  const p = Core.track(s.segs), wps = s.wps.slice(), segs = s.segs.slice();
  let k = 0;
  while (k < p.length - 1 && p[k].d < d) k++;
  if (k > 0 && d - p[k - 1].d < p[k].d - d) k--;
  const { si, ci } = p[k], o = segs[si];
  if (ci <= 0) return { wps, segs, i: si };
  if (ci >= o.coords.length - 1) return { wps, segs, i: si + 1 };
  wps.splice(si + 1, 0, { x: o.coords[ci][0], y: o.coords[ci][1] });
  segs.splice(si, 1, { ...o, id: uid(), coords: o.coords.slice(0, ci + 1) }, { ...o, id: uid(), coords: o.coords.slice(ci) });
  return { wps, segs, i: si + 1 };
}
const cropFrom = (s, d) => { const r = split(s, d); return { wps: r.wps.slice(r.i), segs: r.segs.slice(r.i) }; };
const cropTo = (s, d) => { const r = split(s, d); return { wps: r.wps.slice(0, r.i + 1), segs: r.segs.slice(0, r.i) }; };
const applyCrop = s => s.segs.length ? commit(s) : say('Il ne resterait rien du tracé.');
const closed = () => st.wps.length > 2 && Core.dist([st.wps[0].x, st.wps[0].y], [st.wps[st.wps.length - 1].x, st.wps[st.wps.length - 1].y]) < 30;
// Boucle : change le point de départ sans toucher au parcours
function startFrom(d) {
  const r = split(st, d);
  if (r.i === 0 || r.i === r.wps.length - 1) return;
  const { x, y } = r.wps[r.i];
  commit({ wps: [...r.wps.slice(r.i), ...r.wps.slice(1, r.i), { x, y }], segs: [...r.segs.slice(r.i), ...r.segs.slice(0, r.i)] });
}
function outAndBack() {
  const n = st.wps.length;
  commit({ wps: [...st.wps, ...st.wps.slice(0, n - 1).reverse().map(({ x, y }) => ({ x, y }))], segs: [...st.segs, ...st.segs.map(flip).reverse()] });
}
const reverse = () => commit({ wps: st.wps.slice().reverse(), segs: st.segs.map(flip).reverse() });
// Ferme la boucle en cherchant un retour différent de l'aller
async function closeLoop() {
  if (closed()) return say('Le tracé est déjà une boucle.');
  const a = st.wps[st.wps.length - 1], b = st.wps[0], now = st;
  if (mode() === 'free') return add(b.x, b.y);
  working = 'Je cherche un retour différent de l’aller…'; status();
  const base = pts.map(p => [p.x, p.y]); let best = null;
  for (let alt = 0; alt < 4; alt++) {
    try {
      const c = await Svc.route([a, b], { mode: mode(), ...prefs(), alt }, 30000, () => st === now);
      if (st !== now) break;
      const len = Core.track([{ coords: c }]).pop().d, share = Core.shared(base, c), score = share + len / 40000;
      if (!best || score < best.score) best = { c, score };
      if (share < .15) break;
    } catch { break; }
  }
  working = '';
  if (st !== now) return status();
  if (!best) return add(b.x, b.y);
  const c = best.c, e = c[c.length - 1];
  commit({ wps: [...st.wps, { x: e[0], y: e[1] }], segs: [...st.segs, doneSeg(Core.densify(c, 25), mode())] });
}
function undo() { if (past.length) { closeLoops(); clearPois(); clearRange(); future.push(st); st = past.pop(); dirty = true; refresh(); pump(); } }
function redo() { if (future.length) { closeLoops(); clearPois(); clearRange(); past.push(st); st = future.pop(); dirty = true; refresh(); pump(); } }
// Découpe une ligne en étapes, pour les boucles et les fichiers importés
function slice(c, m, min, parts) {
  const cum = [0];
  for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + Core.dist(c[i - 1], c[i]));
  const total = cum[cum.length - 1], step = Math.max(min, total / parts), cut = [0];
  for (let i = 1; i < c.length - 1; i++) if (cum[i] - cum[cut[cut.length - 1]] >= step && total - cum[i] > step / 2) cut.push(i);
  cut.push(c.length - 1);
  return { wps: cut.map(i => ({ x: c[i][0], y: c[i][1] })), segs: cut.slice(1).map((e, k) => doneSeg(Core.densify(c.slice(cut[k], e + 1), 40), m)) };
}

/* ---------- Petits allers-retours créés par un point posé à côté du chemin ---------- */
function spurs(s = st) {
  const out = [];
  for (let i = 1; i < s.wps.length - 1; i++) {
    const a = s.segs[i - 1], b = s.segs[i];
    if (a.status !== 'done' || b.status !== 'done' || a.mode === 'free' || b.mode === 'free' || s.wps[i].name || s.wps[i].type) continue;
    const A = a.coords, B = b.coords; let k = 0, len = 0;
    while (k + 2 < Math.min(A.length, B.length) && Core.dist(A[A.length - 2 - k], B[1 + k]) < 3) { len += Core.dist(B[k], B[k + 1]); k++; }
    if (len >= 15 && len <= 200) out.push({ i, k, len });
  }
  return out;
}
function trimSpurs() {
  let s = { wps: st.wps.slice(), segs: st.segs.slice() };
  for (let r; (r = spurs(s)[0]);) {
    const A = s.segs[r.i - 1], B = s.segs[r.i], c = B.coords[r.k];
    s.segs[r.i - 1] = { ...A, id: uid(), coords: A.coords.slice(0, A.coords.length - r.k) };
    s.segs[r.i] = { ...B, id: uid(), coords: B.coords.slice(r.k) };
    s.wps[r.i] = { ...s.wps[r.i], x: c[0], y: c[1] };
  }
  commit(s);
}

/* ---------- Calculs en ligne : une demande à la fois pour ménager les serveurs publics ---------- */
let busy = false, reading = false, eleFail = false, working = '';
async function pump() {
  if (busy) return;
  busy = true;
  let i;
  while ((i = st.segs.findIndex(s => s.status === 'todo')) >= 0) {
    const s = st.segs[i], a = st.wps[i], b = st.wps[i + 1];
    if (s.mode === 'free' || Core.dist([a.x, a.y], [b.x, b.y]) < 1) { s.coords = Core.densify([[a.x, a.y, null], [b.x, b.y, null]], 20); s.status = 'done'; }
    else try {
      const c = await Svc.route([a, b], { mode: s.mode, ...prefs() }, 30000, () => st.segs.includes(s));
      s.coords = Core.densify(c, 25); s.status = 'done';
      // Le point se cale sur le chemin trouvé
      const j = st.segs.indexOf(s), e = c[c.length - 1];
      if (j >= 0) { Object.assign(st.wps[j + 1], { x: e[0], y: e[1] }); if (j === 0) Object.assign(st.wps[0], { x: c[0][0], y: c[0][1] }); }
    } catch (e) { s.status = 'error'; s.err = Svc.reason(e); s.coords = [[a.x, a.y, null], [b.x, b.y, null]]; }
    refresh();
  }
  busy = false; refresh(); elevations();
}
async function elevations() {
  if (reading) return;
  reading = true;
  let s;
  while (!busy && (s = st.segs.find(q => q.status === 'done' && !q.ele))) {
    status();
    const c = s.coords, r = await Svc.alts(c);
    s.ele = true; eleFail = !!r.error;
    if (r.z) s.coords = c.map((q, i) => [q[0], q[1], r.z[i], q[3] || 0]); // sinon on garde l'altitude d'origine
    refresh();
  }
  reading = false; if (!busy) refresh();
}

/* ---------- Dessin du tracé ---------- */
const TYPES = { '': ['Étape', 'map-pin'], water: ['Eau', 'droplets'], food: ['Ravitaillement', 'croissant'], top: ['Sommet', 'flag-triangle-right'], view: ['Point de vue', 'eye'], meet: ['Rendez-vous', 'users'], danger: ['Danger', 'triangle-alert'] };
const SYM = { water: 'Drinking Water', food: 'Restaurant', top: 'Summit', view: 'Scenic Area', meet: 'Flag, Blue', danger: 'Danger Area' };
const dot = (cls, size) => L.divIcon({ className: 'wp ' + cls, iconSize: [size, size] });
const badge = n => L.divIcon({ className: 'badge', html: `<svg class="i"><use href="#i-${n}"/></svg>`, iconSize: [26, 26] });
let tint = store.get('tint', 'slope');
// Distances et altitudes du tracé courant, à recalculer dès que st change
function sync() { pts = Core.track(st.segs); an = Core.analyse(pts); }
function refresh() { sync(); drawMap(); drawPanel(); drawProfile(); status(); save(); }
function runs() {
  const out = new Map(); let last = null, cur = null; // un seul trait par couleur, en plusieurs morceaux
  for (let i = 1; i < pts.length; i++) {
    const s = st.segs[pts[i].si];
    const c = s.status !== 'done' ? 'x' : tint === 'soil' ? SOIL[pts[i].k][1] : COL[an.z ? Core.cls(an.grade[Core.at(an, (pts[i].d + pts[i - 1].d) / 2)]) : 0];
    if (last !== c) { if (!out.has(c)) out.set(c, []); cur = [[pts[i - 1].y, pts[i - 1].x]]; out.get(c).push(cur); last = c; }
    cur.push([pts[i].y, pts[i].x]);
  }
  return [...out].map(([c, l]) => ({ c, l }));
}
function wpLabel(i) { const n = st.wps.length, w = st.wps[i]; return w.name || (w.type ? TYPES[w.type][0] : i === 0 ? 'Départ' : i === n - 1 ? 'Arrivée' : 'Étape ' + i); }
function drawMap() {
  lines.clearLayers(); marks.clearLayers(); kms.clearLayers();
  if (view !== 'edit' || loops) return;
  if (pts.length > 1) {
    const all = pts.map(p => [p.y, p.x]);
    L.polyline(all, { color: '#fff', weight: 9, opacity: .9, interactive: false }).addTo(lines);
    runs().forEach(r => L.polyline(r.l, { color: r.c === 'x' ? '#56637c' : r.c, weight: 5, dashArray: r.c === 'x' ? '3 9' : null, interactive: false }).addTo(lines));
    L.polyline(all, { color: '#000', opacity: 0, weight: 22, bubblingMouseEvents: false }).addTo(lines)
      .on('mousemove', e => { if (!pull && !drawing) hover(nearest(e.latlng)); }).on('mouseout', () => { if (!pull) hover(null); }).on('mousedown', grab);
  }
  const n = st.wps.length;
  st.wps.forEach((w, i) => {
    const end = i === 0 || i === n - 1;
    const m = L.marker([w.y, w.x], { icon: w.type ? badge(TYPES[w.type][1]) : dot(i === 0 ? 'st' : i === n - 1 ? 'en' : w.name ? 'nm' : '', end ? 18 : w.name ? 15 : 12), draggable: true, zIndexOffset: i === 0 ? 600 : end || w.type ? 500 : 0, title: wpLabel(i), alt: wpLabel(i) }).addTo(marks);
    m.on('dragend', () => { const p = m.getLatLng(); moveWp(i, p.lng, p.lat); }).on('click', () => wpMenu(i));
  });
  drawKm();
}
function drawKm() {
  kms.clearLayers();
  if (view !== 'edit' || loops || an.total < 1000) return;
  const mpp = 40075016 * Math.cos(map.getCenter().lat * Math.PI / 180) / 256 / 2 ** map.getZoom();
  const k = [1, 2, 5, 10, 20, 50].find(q => q * 1000 / mpp > 55) || 100;
  let j = 0;
  for (let d = k; d * 1000 < an.total; d += k) {
    while (pts[j].d < d * 1000) j++;
    L.marker([pts[j].y, pts[j].x], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'km', html: d, iconSize: [d > 99 ? 30 : 24, 18] }) }).addTo(kms);
  }
}
map.on('zoomend', drawKm);
// Distance, le long du tracé, du point le plus proche de la souris
function nearest(ll) {
  const q = map.latLngToLayerPoint(ll); let best = Infinity, at = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = map.latLngToLayerPoint([pts[i - 1].y, pts[i - 1].x]), b = map.latLngToLayerPoint([pts[i].y, pts[i].x]);
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l)) : 0;
    const e = (a.x + t * dx - q.x) ** 2 + (a.y + t * dy - q.y) ** 2;
    if (e < best) { best = e; at = pts[i - 1].d + (pts[i].d - pts[i - 1].d) * t; }
  }
  return at;
}
function posAt(d) {
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = lo + hi >> 1; pts[m].d < d ? lo = m : hi = m; }
  const a = pts[lo], b = pts[hi], t = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
  return [a.y + (b.y - a.y) * t, a.x + (b.x - a.x) * t];
}

/* ---------- Gestes sur la carte ---------- */
const popupOpen = () => map._popup && map._popup.isOpen && map._popup.isOpen();
// Menu posé sur la carte : [icône, texte, action]
function menuAt(latlng, title, sub, items, extra) {
  const box = el('div', { class: 'pop' }, el('div', { class: 'pt' }, el('b', {}, title), sub ? el('span', {}, sub) : null), extra || null,
    ...items.filter(Boolean).map(([ic, t, f]) => el('button', { onclick: () => { map.closePopup(); f(); } }, icon(ic), t)));
  L.popup({ offset: [0, -4], maxWidth: 300, minWidth: 268, autoPanPaddingTopLeft: [12, 60], autoPanPaddingBottomRight: [Sheet.phone.matches ? 66 : 12, under() + 70], closeOnClick: false, closeOnEscapeKey: false }).setLatLng(latlng).setContent(box).openOn(map);
  return box;
}
function wpMenu(i, focusName) {
  const w = st.wps[i], n = st.wps.length;
  const name = el('input', { value: '', 'aria-label': 'Nom de l’étape', placeholder: wpLabel(i), maxlength: 60, autocomplete: 'off' }); name.value = w.name || '';
  const type = el('select', { 'aria-label': 'Type de repère' }, ...Object.entries(TYPES).map(([k, [t]]) => el('option', { value: k }, t))); type.value = w.type || '';
  const apply = () => { const v = name.value.trim(), cur = st.wps[i]; if (!cur || v === (cur.name || '') && type.value === (cur.type || '')) return; annotate(i, { name: v || undefined, type: type.value || undefined }); };
  name.onchange = apply; type.onchange = apply; name.onkeydown = e => { if (e.key === 'Enter') { apply(); map.closePopup(); } };
  const at = distOf(i);
  menuAt([w.y, w.x], wpLabel(i), i ? 'au km ' + nf(at / 1000, 1) : '', [
    n > 1 && i < n - 1 && !(i === 0 && closed()) && [i === 0 ? 'repeat' : 'corner-up-right', i === 0 ? 'Revenir au départ' : 'Prolonger jusqu’ici', () => i === 0 ? closeLoop() : add(w.x, w.y)],
    i > 0 && n > 2 && ['arrow-up', 'Passer plus tôt', () => swap(i, i - 1)],
    i < n - 1 && n > 2 && ['arrow-down', 'Passer plus tard', () => swap(i, i + 1)],
    ['route', 'Proposer des boucles d’ici', () => startAt(w.x, w.y, { name: w.name, force: true })],
    ['trash-2', 'Supprimer', () => removeWp(i)],
  ], el('div', { class: 'pf' }, name, type));
  if (focusName) name.focus();
}
const swap = (i, j) => { const W = st.wps.slice(); [W[i], W[j]] = [W[j], W[i]]; reorder(W); };
// Distance parcourue à l'étape i
function distOf(i) { let d = 0; for (const p of pts) { if (p.si >= i) break; d = p.d; } return i === 0 ? 0 : d; }
function lineMenu(d, latlng) {
  const s = st.segs[pts[Math.max(1, pts.findIndex(p => p.d >= d))].si], si = st.segs.indexOf(s), z = an.z ? an.z[Core.at(an, d)] : null;
  menuAt(latlng, 'km ' + nf(d / 1000, 2), z == null ? '' : nf(z) + ' m', [
    ['map-pin', 'Ajouter un repère', () => { const r = split(st, d); commit({ wps: r.wps, segs: r.segs }, { annotate: true }); wpMenu(r.i, true); }],
    ['corner-up-right', 'Prolonger jusqu’ici', () => add(latlng.lng, latlng.lat)],
    closed() ? ['repeat', 'Partir d’ici', () => startFrom(d)] : ['scissors', 'Commencer ici', () => applyCrop(cropFrom(st, d))],
    ['scissors', 'Terminer ici', () => applyCrop(cropTo(st, d))],
    s.mode === 'free' ? ['route', 'Suivre les chemins sur cette portion', () => setSegMode(si, mode() === 'free' ? 'trail' : mode())] : ['route-off', 'Tout droit sur cette portion', () => setSegMode(si, 'free')],
  ]);
}
const setSegMode = (i, m) => commit({ wps: st.wps, segs: st.segs.map((s, k) => k === i ? seg(st.wps[i], st.wps[i + 1], m) : s) });

let pull = null, quiet = 0, drawing = false;
map.on('click', e => {
  if (Date.now() < quiet || !e.originalEvent || drawing) return;
  if (popupOpen()) return map.closePopup();
  const { lng, lat } = e.latlng;
  view === 'home' || !st.wps.length ? startAt(lng, lat, { still: true }) : add(lng, lat);
});
// Appuyer sur le tracé : un clic ouvre le menu, tirer le fait passer ailleurs
function grab(e) {
  if (e.originalEvent.button || drawing) return;
  L.DomEvent.stop(e.originalEvent); map.dragging.disable();
  const d = nearest(e.latlng); let i = 1;
  while (i < pts.length - 1 && pts[i].d < d) i++;
  pull = { si: pts[i].si, d, from: e.containerPoint, moved: false, ll: e.latlng };
  map.on('mousemove', pulling); document.addEventListener('mouseup', release, { once: true });
}
function pulling(e) {
  if (!pull.moved && e.containerPoint.distanceTo(pull.from) < 5) return;
  pull.moved = true; pull.ll = e.latlng; cursor.setLatLng(e.latlng).addTo(map);
  const a = st.wps[pull.si], b = st.wps[pull.si + 1], l = [[a.y, a.x], e.latlng, [b.y, b.x]];
  pull.line ? pull.line.setLatLngs(l) : pull.line = L.polyline(l, { color: INK, weight: 3, dashArray: '4 8', interactive: false }).addTo(map);
}
function release() {
  const p = pull; pull = null; quiet = Date.now() + 250;
  map.off('mousemove', pulling); map.dragging.enable(); cursor.remove(); if (p.line) p.line.remove();
  if (p.moved) return insertWp(p.si, { x: p.ll.lng, y: p.ll.lat });
  popupOpen() ? map.closePopup() : lineMenu(p.d, L.latLng(posAt(p.d)));
}

/* Dessin à main levée : le trait est simplifié puis recalé sur les chemins (ou gardé tel quel en mode Libre) */
let stroke = null;
function setDraw(on) {
  drawing = on; $('draw').setAttribute('aria-pressed', on); $('map').classList.toggle('pen', on);
  on ? map.dragging.disable() : map.dragging.enable(); if (on && Sheet.at !== 'peek') Sheet.set('peek'); status();
}
$('map').addEventListener('pointerdown', e => {
  if (!drawing || e.button || !e.isPrimary || e.target.closest('.leaflet-control')) return;
  e.preventDefault(); map.closePopup();
  const ll = q => map.mouseEventToLatLng(q);
  stroke = { l: [ll(e)], line: L.polyline([ll(e)], { color: LINE, weight: 4, interactive: false }).addTo(map) };
  const move = q => { if (q.pointerId === e.pointerId) { stroke.l.push(ll(q)); stroke.line.setLatLngs(stroke.l); } };
  document.addEventListener('pointermove', move);
  const end = q => {
    if (q.pointerId !== e.pointerId) return;
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
    const s = stroke; stroke = null; s.line.remove(); quiet = Date.now() + 400;
    if (view === 'home') { fresh(); setView('edit'); }
    const px = s.l.map(q => { const p = map.latLngToContainerPoint(q); return { x: p.x, y: p.y, ll: q }; });
    let k = Core.simplify(px, mode() === 'free' ? 2 : 14);
    if (k.length < 2 || Math.hypot(k[0].x - k[k.length - 1].x, k[0].y - k[k.length - 1].y) < 8 && k.length < 3) { if (!st.wps.length) add(k[0].ll.lng, k[0].ll.lat); return; }
    // Un trait qui reprend au bout du tracé le prolonge
    const last = st.wps[st.wps.length - 1];
    if (last) { const q = map.latLngToContainerPoint([last.y, last.x]); if (Math.hypot(q.x - k[0].x, q.y - k[0].y) < 28) k = k.slice(1); }
    const W = st.wps.slice(), S = st.segs.slice();
    if (mode() === 'free') {
      const c = k.map(p => [p.ll.lng, p.ll.lat, null]);
      if (last) c.unshift([last.x, last.y, null]); else W.push({ x: c[0][0], y: c[0][1] });
      W.push({ x: c[c.length - 1][0], y: c[c.length - 1][1] }); S.push(doneSeg(Core.densify(c, 20), 'free'));
    } else {
      while (k.length > 14) k = k.filter((_, i) => i === 0 || i === k.length - 1 || i % 2 === 0);
      for (const p of k) { const w = { x: p.ll.lng, y: p.ll.lat }; if (W.length) S.push(seg(W[W.length - 1], w, mode())); W.push(w); }
    }
    commit({ wps: W, segs: S });
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
});

/* ---------- Message en haut de la carte ---------- */
let flash = null, flashT;
function say(text, ms = 6000, label = '', f = null) { flash = { text, label, f }; clearTimeout(flashT); flashT = setTimeout(() => { flash = null; status(); }, ms); status(); }
$('act').onclick = () => { const f = $('act')._f; flash = null; status(); if (f) f(); };
function status() {
  const bad = st.segs.filter(s => s.status === 'error'), todo = st.segs.some(s => s.status === 'todo');
  let text = '', label = '', f = null, spin = false;
  if (offline() && !flash) text = 'Cartes injoignables. Vérifie ta connexion internet.';
  else if (flash) ({ text, label, f } = flash);
  else if (drawing) { text = touch ? 'Dessine avec le doigt.' : 'Dessine en gardant le bouton appuyé. Échap pour terminer.'; label = 'Terminer'; f = () => setDraw(false); }
  else if (working) { text = working; spin = true; }
  else if (view === 'edit' && bad.length) {
    text = { net: 'Service d’itinéraire injoignable. Vérifie ta connexion.', busy: 'Service d’itinéraire saturé.', none: 'Aucun chemin trouvé ici. Déplace le point, ou passe en ligne droite.' }[bad[0].err] || 'Itinéraire non calculé.';
    label = 'Réessayer'; f = () => { st.segs.forEach(s => { if (s.status === 'error') s.status = 'todo'; }); refresh(); pump(); };
  } else if (view === 'edit' && todo && busy) { text = 'Calcul de l’itinéraire…'; spin = true; }
  else if (view === 'edit' && !busy && reading) { text = 'Lecture des altitudes…'; spin = true; }
  else if (view === 'edit' && eleFail && st.segs.length) text = 'Altitudes IGN indisponibles, le dénivelé est moins précis.';
  else if (view === 'edit' && !st.wps.length) text = tap + ' la carte pour placer le départ.';
  $('msgt').textContent = text; $('spin').hidden = !spin; $('act').hidden = !label; $('act').textContent = label; $('act')._f = f; $('msg').hidden = !text;
}

/* ---------- Profil ---------- */
let hov = null, band = null, sel = null;
const cv = $('prof'), PL = 44, PR = 10, PT = 8, PB = 20;
const nice = (r, n) => { const e = 10 ** Math.floor(Math.log10(r / n)), f = r / n / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; };
$('leg').append(...SLOPE.map(([k, t]) => el('span', {}, el('i', { style: 'background:' + COL[k] }), t)));
function drawProfile() {
  const show = view === 'edit' && !loops && !!an.z;
  if ($('profw').hidden === show) { $('profw').hidden = !show; place(); }
  if (!show || $('profw').classList.contains('shut')) return readout();
  const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !h) return readout();
  const skip = Math.max(1, Math.floor(an.n / (w * 1.5))); // inutile de tracer plus de points que de pixels
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.font = '400 11px Geist,system-ui,sans-serif';
  cv.setAttribute('aria-label', `Profil altimétrique : ${km(an.total)}, ${nf(an.up)} m de montée, de ${nf(an.min)} à ${nf(an.max)} m`);
  const mid = (an.min + an.max) / 2, span = Math.max(an.max - an.min, 60) * 1.1, ys = nice(span, 4), y0 = an.min >= 0 ? Math.max(0, mid - span / 2) : mid - span / 2, y1 = y0 + span;
  const X = d => PL + d / an.total * (w - PL - PR), Y = z => h - PB - (z - y0) / (y1 - y0) * (h - PT - PB);
  c.strokeStyle = T.line; c.fillStyle = T.soft; c.lineWidth = 1; c.textAlign = 'right'; c.textBaseline = 'middle';
  for (let z = Math.ceil(y0 / ys) * ys + 0; z <= y1 + .01; z += ys) { const y = Math.round(Y(z)) + .5; c.beginPath(); c.moveTo(PL, y); c.lineTo(w - PR, y); c.stroke(); c.fillText(nf(z), PL - 7, Math.max(7, y)); }
  const len = an.total / 1000, xs = nice(len, w < 500 ? 4 : 9); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (let x = 0; x <= len + 1e-9; x += xs) c.fillText(nf(x, xs < .1 ? 2 : xs < 1 ? 1 : 0) + (x === 0 ? ' km' : ''), Math.max(PL + 9, Math.min(w - 14, X(x * 1000))), h - 5);
  const soil = tint === 'soil'; let j = 0;
  const colAt = i => { if (!soil) return COL[Core.cls(an.grade[i])]; const d = i * an.step; while (j < pts.length - 1 && pts[j].d < d) j++; return SOIL[pts[j].k][1]; };
  for (let i = 0; i < an.n - 1;) {
    const k = colAt(i); let e = i + 1;
    while (e < an.n - 1 && colAt(e) === k) e++;
    c.fillStyle = k; c.beginPath(); c.moveTo(X(i * an.step), h - PB);
    for (let q = i; q < e; q += skip) c.lineTo(X(q * an.step), Y(an.z[q]));
    c.lineTo(X(e * an.step), Y(an.z[e]));
    c.lineTo(Math.min(w - PR, X(e * an.step) + .4), h - PB); c.fill(); i = e;
  }
  c.strokeStyle = T.ink; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < an.n; i += skip) c.lineTo(X(i * an.step), Y(an.z[i])); c.lineTo(X((an.n - 1) * an.step), Y(an.z[an.n - 1])); c.stroke();
  const b = band || sel;
  if (b) { c.globalAlpha = .6; c.fillStyle = T.raise; c.fillRect(PL, PT, X(b[0]) - PL, h - PB - PT); c.fillRect(X(b[1]), PT, w - PR - X(b[1]), h - PB - PT); c.globalAlpha = 1; c.fillStyle = T.ink; c.fillRect(X(b[0]), h - PB, X(b[1]) - X(b[0]), 3); }
  // Repères nommés
  c.fillStyle = T.ink; st.wps.forEach((q, i) => { if (!q.name && !q.type || i === 0) return; const x = X(distOf(i)); c.beginPath(); c.arc(x, Y(an.z[Core.at(an, distOf(i))]) - 8, 3, 0, 7); c.fill(); });
  if (hov != null && hov <= an.total) { const i = Core.at(an, hov), x = X(hov); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, PT); c.lineTo(x, h - PB); c.stroke(); c.fillStyle = T.raise; c.beginPath(); c.arc(x, Y(an.z[i]), 4.5, 0, 7); c.fill(); c.stroke(); }
  readout();
}
function readout() {
  let t = ['Profil'];
  if (an.z && sel && !drag) { const s = Core.range(an, ...sel); t = [`km ${nf(s.from / 1000, 1)} à ${nf(s.to / 1000, 1)}`, km(s.len, 2), `+${nf(s.up)} m`, `−${nf(s.down)} m`]; }
  else if (an.z && hov != null) { const i = Core.at(an, hov), g = Math.round(an.grade[i]) || 0; t = ['km ' + nf(hov / 1000, 2), nf(an.z[i]) + ' m', `pente ${g > 0 ? '+' : g < 0 ? '−' : ''}${nf(Math.abs(g))} %`]; }
  $('read').replaceChildren(...t.map(x => el('span', {}, x)));
  $('range').hidden = !sel || !!drag; $('leg').hidden = !!sel || tint === 'soil';
}
let hovT = 0;
function hover(d) {
  if (d == null && hov == null) return;
  hov = d; if (hovT) return;
  hovT = requestAnimationFrame(() => { hovT = 0; if (hov == null || pts.length < 2) cursor.remove(); else cursor.setLatLng(posAt(hov)).addTo(map); drawProfile(); });
}
const dAt = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left - PL) / (r.width - PL - PR))) * an.total; };
let drag = null;
function clearRange() { sel = null; drag = null; }
cv.onpointerdown = e => { drag = { x: e.clientX, d: dAt(e), on: false }; try { cv.setPointerCapture(e.pointerId); } catch {} };
cv.onpointermove = e => { const d = dAt(e); if (drag && Math.abs(e.clientX - drag.x) > 5) drag.on = true; if (drag && drag.on && e.pointerType !== 'touch') sel = [Math.min(d, drag.d), Math.max(d, drag.d)]; hover(d); };
cv.onpointerup = e => { const g = drag; drag = null; if (!g) return; if (!g.on) { if (sel) sel = null; else map.panTo(posAt(dAt(e))); } drawProfile(); };
cv.onpointerleave = () => { if (!drag) hover(null); };
const lineBetween = (a, b) => [posAt(a), ...pts.filter(p => p.d > a && p.d < b).map(p => [p.y, p.x]), posAt(b)];
$('rzoom').onclick = () => fitTo(lineBetween(...sel));
$('rkeep').onclick = () => { const [a, b] = sel; applyCrop(cropFrom(cropTo(st, b), a)); fit(); };
$('rx').onclick = () => { clearRange(); drawProfile(); };
const fold = shut => { $('profw').classList.toggle('shut', shut); $('pt').setAttribute('aria-expanded', !shut); store.set('shut', shut); place(); drawProfile(); };
// La barre d'outils et le zoom se placent au-dessus du profil
function place() {
  const phone = Sheet.phone.matches, home = phone ? $('profslot') : $('mapw');
  if ($('profw').parentNode !== home) home.append($('profw'));
  root.style.setProperty('--pb', phone || $('profw').hidden ? '0px' : $('profw').offsetHeight + 'px');
}
new ResizeObserver(() => { map.invalidateSize(); place(); drawProfile(); }).observe($('mapw'));
Sheet.init();

/* ---------- Panneau Parcours ---------- */
// Les heures sont celles du lieu de départ, utile outre-mer
const ZONES = [['Indian/Reunion', 55, 56, -21.6, -20.7], ['Indian/Mayotte', 44.9, 45.4, -13.1, -12.6], ['America/Guadeloupe', -61.9, -60.9, 15.8, 16.6], ['America/Martinique', -61.3, -60.7, 14.3, 15], ['America/Cayenne', -54.7, -51.5, 2, 6], ['Pacific/Noumea', 163, 169, -23, -19], ['Pacific/Tahiti', -152, -149, -18, -16], ['Europe/Paris', -5.5, 9.8, 41.2, 51.3]];
const zone = () => { const w = st.wps[0], z = w && ZONES.find(([, a, b, c, d]) => w.x > a && w.x < b && w.y > c && w.y < d); return z ? z[0] : Intl.DateTimeFormat().resolvedOptions().timeZone; };
const clock = d => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone() }).replace(':', ' h ');
const span = sec => { const m = Math.round(sec / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const paceText = sec => { const s = Math.round(sec); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function pace() { const m = /^\s*(\d{1,2})(?:[:'’h](\d{1,2}))?\s*$/.exec($('pace').value); if (!m) return null; const s = +m[1] * 60 + (+m[2] || 0); return s >= 120 && s <= 1800 && (+m[2] || 0) < 60 ? s : null; }
function when() {
  if (!$('day').value || !$('hour').value) return null;
  const utc = new Date($('day').value + 'T' + $('hour').value + ':00Z'), p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: zone(), hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(utc).forEach(x => p[x.type] = +x.value);
  return new Date(+utc - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - utc)); // retire le décalage du lieu
}
let allSteps = false;
function drawPanel() {
  const has = st.segs.length > 0, pend = st.segs.some(s => s.status === 'todo'), z = an.z;
  $('empty').hidden = has; $('full').hidden = !has;
  $('emptyh').textContent = st.wps.length ? 'Départ posé' : 'Pose un départ';
  $('emptyp').textContent = st.wps.length ? (touch ? 'Touche la carte plus loin' : 'Clique plus loin sur la carte') + ' pour tracer toi-même, ou choisis une boucle toute prête dans l’onglet Boucles.' : tap + ' la carte ou cherche une adresse. Des boucles te sont proposées aussitôt.';
  for (const k of ['exp', 'snd', 'back', 'rev']) $(k).disabled = !has || pend;
  $('loop').disabled = !has || pend; $('clear').disabled = !st.wps.length; $('undo').disabled = !past.length; $('redo').disabled = !future.length; $('fit').disabled = !has && !loops; $('again').disabled = !st.segs.some(s => s.mode !== 'import' && s.mode !== 'free');
  if (!has) return;
  $('dist').textContent = nf(an.total / 1000, an.total >= 1e5 ? 1 : 2);
  $('up').textContent = z ? nf(an.up) + ' m' : '…'; $('down').textContent = z ? nf(an.down) + ' m' : '…'; $('top').textContent = z ? nf(an.max) + ' m' : '…';
  $('eff').textContent = z ? nf(an.total / 1000 + an.up / 100, 1) : '…';
  const sp = pend ? [] : spurs(), total = sp.reduce((a, s) => a + s.len * 2, 0);
  $('spur').hidden = !sp.length; $('spurt').textContent = `${plural(sp.length, 'petit aller-retour').replace('petit aller-retours', 'petits allers-retours')} de trop, ${nf(total)} m en tout.`;
  drawSteps(); drawSoil(); drawClimbs(); drawTime();
}
$('spurb').onclick = trimSpurs;
function drawSteps() {
  const n = st.wps.length, key = i => i === 0 || i === n - 1 || st.wps[i].name || st.wps[i].type, extra = st.wps.filter((_, i) => !key(i)).length;
  $('stepn').textContent = n; $('allsteps').hidden = !extra; $('allsteps').textContent = allSteps ? 'Masquer les points intermédiaires' : `Afficher ${extra > 1 ? `les ${extra} points intermédiaires` : 'le point intermédiaire'}`;
  let from = null;
  $('steps').replaceChildren(...st.wps.map((w, i) => {
    if (!allSteps && !key(i)) return '';
    const go = delta => { const j = i + delta; if (j < 0 || j >= n) return; const W = st.wps.slice(); W.splice(j, 0, ...W.splice(i, 1)); reorder(W); const b = $('steps').querySelector(`[data-i="${j}"]`); if (b) b.focus(); };
    const li = el('li', { draggable: allSteps || !extra, class: i === 0 ? 'first' : i === n - 1 ? 'last' : '' },
      el('button', { class: 'open', 'data-i': i, 'aria-description': 'Alt et flèches pour déplacer', onclick: () => { map.panTo([w.y, w.x]); wpMenu(i); }, onkeydown: e => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && (allSteps || !extra)) { e.preventDefault(); go(e.key === 'ArrowUp' ? -1 : 1); } } },
        el('i', { class: 'pin' }, w.type ? icon(TYPES[w.type][1]) : ''), el('span', {}, wpLabel(i)), el('small', {}, i ? km(distOf(i)) : '')),
      el('button', { class: 't sm del', 'aria-label': 'Supprimer ' + wpLabel(i), onclick: () => removeWp(i) }, icon('x')));
    li.ondragstart = e => { from = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); li.classList.add('mv'); };
    li.ondragend = () => { from = null; li.classList.remove('mv'); };
    li.ondragover = e => { if (from != null) { e.preventDefault(); e.stopPropagation(); li.classList.add('over'); } };
    li.ondragleave = () => li.classList.remove('over');
    li.ondrop = e => { if (from == null) return; e.preventDefault(); e.stopPropagation(); if (from !== i) { const W = st.wps.slice(); W.splice(i, 0, ...W.splice(from, 1)); reorder(W); } };
    return li;
  }));
}
$('allsteps').onclick = () => { allSteps = !allSteps; drawSteps(); };
function drawSoil() {
  const s = Core.soils(pts), t = s.reduce((a, b) => a + b, 0) || 1, l = [3, 2, 1, 0].filter(i => s[i] / t >= .005);
  $('s-soil').hidden = s[0] / t > .95; // fichier importé : nature du sol inconnue
  $('soil').replaceChildren(...l.map(i => el('i', { style: `width:${s[i] / t * 100}%;background:${SOIL[i][1]}` })));
  $('soilt').replaceChildren(...l.map(i => el('span', {}, el('i', { style: 'background:' + SOIL[i][1] }), `${SOIL[i][0]} ${nf(s[i] / t * 100)} %`)));
}
function drawClimbs() {
  const l = Core.climbs(an, an.z ? Math.max(15, Math.min(40, (an.max - an.min) * .4)) : 40);
  $('s-climbs').hidden = !l.length; $('cln').textContent = l.length || '';
  const on = q => () => { band = [q.from, q.to]; drawProfile(); }, off = () => { band = null; drawProfile(); };
  $('cl').replaceChildren(...l.slice().sort((a, b) => b.gain - a.gain).slice(0, 8).sort((a, b) => a.from - b.from).map(q => el('li', {},
    el('button', { onmouseenter: on(q), onfocus: on(q), onmouseleave: off, onblur: off, onclick: () => fitTo(lineBetween(q.from, q.to)) },
      el('b', {}, `+${nf(q.gain)} m`), el('span', {}, `au km ${nf(q.from / 1000, 1)}, ${nf(q.pct)} % sur ${km(q.len)}`)))));
}
let wxKey = '';
function drawTime() {
  const p = pace(); $('pace').setAttribute('aria-invalid', p == null);
  const sec = p && an.total ? p * (an.total / 1000 + an.up / 100) : 0, t0 = when(), end = t0 && sec ? new Date(+t0 + sec * 1000) : null;
  $('time').textContent = sec ? span(sec) : '';
  $('arr').textContent = end ? clock(end) : '…'; $('whens').textContent = end ? `${clock(t0)} à ${clock(end)}` : '';
  const w = st.wps[0], sun = t0 && w ? Core.sun(new Date($('day').value + 'T12:00'), w.y, w.x) : null;
  $('sun').textContent = sun ? `${clock(sun.rise)} à ${clock(sun.set)}` : '…';
  const night = sun && end && (t0 < sun.rise || end > sun.set);
  $('dark').hidden = !night; if (night) $('dark').lastChild.textContent = t0 < sun.rise ? 'Tu pars avant le lever du soleil : prends une frontale.' : 'Tu arrives après le coucher du soleil : prends une frontale.';
  if ($('s-splits').open) {
    const rows = p ? Core.splits(an, p) : [];
    $('splith').textContent = t0 ? 'Heure' : 'Temps';
    $('splits').tBodies[0].replaceChildren(...rows.map((r, i) => { const len = i ? r.km - rows[i - 1].km : r.km; return el('tr', {}, el('th', { scope: 'row' }, nf(r.km, Number.isInteger(r.km) ? 0 : 1)), el('td', {}, nf(r.up)), el('td', {}, nf(r.down)), el('td', {}, paceText(r.sec / len)), el('td', {}, t0 ? clock(new Date(+t0 + r.total * 1000)) : span(r.total))); }));
  }
  if ($('s-when').open && t0 && w && !busy) {
    const k = [w.x.toFixed(2), w.y.toFixed(2), +t0].join();
    if (k !== wxKey) {
      wxKey = k; $('wx').textContent = '…';
      Svc.weather(w.x, w.y, +t0).then(m => { if (wxKey !== k) return; $('wx').textContent = m ? `${nf(m.temp)} °C, ${m.text}${/pluie|averse|orage|bruine/.test(m.text) ? ` (${nf(m.rain || 0)} %)` : m.rain >= 10 ? `, pluie ${nf(m.rain)} %` : ''}, vent ${nf(m.wind)} km/h` : 'Pas encore de prévision'; }, () => { if (wxKey === k) { $('wx').textContent = 'Indisponible pour le moment'; wxKey = ''; } });
    }
  }
}
{
  // Départ proposé : demain à 9 h, ou aujourd'hui s'il est encore tôt
  const d = new Date(), h = store.get('hour', '09:00'); if (d.toTimeString().slice(0, 5) > h) d.setDate(d.getDate() + 1);
  const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  $('day').value = iso(d); $('day').min = iso(new Date()); $('hour').value = h; $('pace').value = store.get('pace', '6:00');
}
$('pace').oninput = () => { if (pace()) store.set('pace', $('pace').value); drawTime(); };
$('hour').onchange = () => { if ($('hour').value) store.set('hour', $('hour').value); drawTime(); }; $('day').onchange = drawTime;
document.querySelectorAll('details.sec').forEach(d => { const o = store.get('open', {}); if (d.id in o) d.open = o[d.id]; d.ontoggle = () => { const s = store.get('open', {}); if (s[d.id] === d.open) return; store.set('open', { ...s, [d.id]: d.open }); if (st.segs.length) drawTime(); }; });

/* ---------- Points utiles autour du tracé ---------- */
let pois = [], poiOn = new Set(), poiRun = 0;
$('poik').append(...Object.entries(Svc.KINDS).map(([k, v]) => el('button', { 'data-k': k, 'aria-pressed': 'false', onclick: () => { poiOn.has(k) ? poiOn.delete(k) : poiOn.add(k); loadPois(); } }, icon(v.icon), v.label)));
function clearPois() { poiRun++; pois = []; poiOn.clear(); drawPois(''); }
function drawPois(text) {
  poiL.clearLayers();
  document.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', poiOn.has(b.dataset.k)));
  $('poit').textContent = text; $('poin').textContent = pois.length || '';
  const open = p => menuAt([p.y, p.x], p.name, `au km ${nf(p.d / 1000, 1)}, à ${nf(Math.round(p.off / 10) * 10)} m du tracé`, [['corner-up-right', 'Passer par ici', () => addBest({ x: p.x, y: p.y, name: p.name, type: { water: 'water', food: 'food', view: 'view' }[p.kind] })]]);
  pois.forEach(p => L.marker([p.y, p.x], { icon: L.divIcon({ className: 'poi ' + p.kind, html: `<svg class="i"><use href="#i-${Svc.KINDS[p.kind].icon}"/></svg>`, iconSize: [24, 24] }), title: p.name, alt: p.name, bubblingMouseEvents: false }).on('click', () => open(p)).addTo(poiL));
  $('poil').replaceChildren(...pois.slice(0, 40).map(p => el('li', {}, el('button', { onclick: () => { map.panTo([p.y, p.x]); open(p); } }, el('b', {}, 'km ' + nf(p.d / 1000, 1)), el('span', {}, p.name)))));
}
async function loadPois() {
  const run = ++poiRun, kinds = [...poiOn]; pois = [];
  if (!kinds.length) return drawPois('');
  drawPois('Recherche le long du tracé…');
  const n = Math.min(60, Math.max(2, Math.ceil(an.total / 250))), line = Array.from({ length: n + 1 }, (_, i) => posAt(an.total * i / n));
  try {
    const l = await Svc.pois(kinds, line, Math.max(200, Math.round(an.total / n / 2)));
    if (run !== poiRun) return;
    for (const e of l) { let off = Infinity, d = 0; for (const p of pts) { const x = Core.dist([p.x, p.y], [e.x, e.y]); if (x < off) { off = x; d = p.d; } } if (off <= 150) pois.push({ ...e, d, off }); }
    pois.sort((a, b) => a.d - b.d); drawPois(pois.length ? 'À moins de 150 m. Ajoutés au GPX tant qu’ils sont affichés.' : 'Rien de connu à moins de 150 m du tracé.');
  } catch (e) { if (run === poiRun) { poiOn.clear(); drawPois(e.http ? 'Service de points utiles saturé. Réessaie dans un instant.' : 'Service de points utiles injoignable.'); } }
}

/* ---------- Boucles proposées ---------- */
let loops = null, loopRun = 0;
const target = () => { const k = parseFloat($('km').value.replace(',', '.')); return k >= 2 && k <= 60 ? k : null; };
function closeLoops() { loopRun++; if (!loops) return; loops = null; sugL.clearLayers(); drawLoops(); }
async function suggest({ still = false } = {}) {
  const s = st.wps[0], k = target(); $('km').setAttribute('aria-invalid', !k);
  tab('loops');
  if (!k) return say('Indique une distance entre 2 et 60 km.');
  if (!s) return say(`Place d’abord le départ : cherche une adresse ou ${tap.toLowerCase()} la carte.`);
  if (st.segs.some(x => x.status === 'todo')) return say('Attends la fin du calcul en cours, puis relance.');
  saveLoopPrefs(); closeLoops(); map.closePopup(); setDraw(false);
  const run = loopRun, near = radio('forme') === 'hood', radius = +radio('zone');
  const f = $('sugf').value, kind = f === 'paved' ? 'road' : f === 'dirt' ? 'trail' : mode() === 'road' ? 'road' : 'trail';
  loops = { list: [], on: 0, near, start: s, wait: true, mode: kind, text: 'Je cherche des boucles autour du départ…' };
  if (Sheet.phone.matches) { Sheet.set('half'); document.querySelector('.side').scrollTop = 0; }
  drawMap(); drawProfile(); drawLoops(); drawPanel(); status();
  const r = await Loops.find({ start: s, km: k, shape: radio('forme'), radius, relief: radio('relief'), surface: $('sugf').value, heading: $('sugo').value, mode: mode() === 'road' ? 'road' : 'trail', tech: $('tech').value, uturn: near && $('sugt').checked },
    () => run === loopRun, list => { if (run !== loopRun) return; const first = !loops.list.length; loops.list = list.slice(); if (first || !near && list.length === 1) showLoops(still); drawLoops(); });
  if (run !== loopRun) return;
  const l = r.list, L0 = l.map(q => q.an.total);
  const mine = loops.picked ? l.indexOf(loops.list[loops.on]) : -1; // le choix déjà fait reste choisi une fois la liste triée
  Object.assign(loops, { list: l, on: Math.max(0, mine), wait: false, mode: r.mode,
    text: l.length > 1 ? `${l.length} boucles, de ${nf(Math.min(...L0) / 1000, 1)} à ${km(Math.max(...L0))}.` : l.length ? '1 seule boucle trouvée ici.'
      : { net: 'Service d’itinéraire injoignable. Vérifie ta connexion.', busy: 'Service d’itinéraire saturé. Réessaie dans un instant.' }[r.fail] || 'Aucune boucle trouvée à cette distance. Change la distance ou déplace le départ.' });
  drawLoops(); drawPanel(); if (l.length && !loops.picked) showLoops(true);
}
// La zone est-elle entièrement visible, hors barre d'outils, profil et panneau ?
function clear(b) {
  const p = pads(), z = map.getSize(), a = map.latLngToContainerPoint(b.getNorthWest()), c = map.latLngToContainerPoint(b.getSouthEast());
  return a.x >= 12 && a.y >= 12 && c.x <= z.x - 12 && c.y <= z.y - p.paddingBottomRight[1] + 12;
}
function showLoops(still) {
  const b = L.latLngBounds(loops.list.flatMap(q => q.p.map(z => [z.y, z.x])));
  if (!still || !clear(b) || loops.near && map.getZoom() < map.getBoundsZoom(b) - 1) frame(b);
}
function spark(a) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path'), n = 48, h = 30, r = Math.max(a.max - a.min, 60);
  let d = 'M0 ' + h; for (let i = 0; i <= n; i++) d += `L${i * 2} ${(h - 2 - (a.z[Math.round(i / n * (a.n - 1))] - a.min) / r * (h - 5)).toFixed(1)}`;
  p.setAttribute('d', d + `L${n * 2} ${h}Z`); s.setAttribute('viewBox', `0 0 ${n * 2} ${h}`); s.setAttribute('aria-hidden', 'true'); s.append(p); return s;
}
function loopTags(l) {
  const o = l.map(() => []); if (l.length < 2) return o;
  const top = (f, t) => { let b = 0; l.forEach((q, i) => { if (f(q) > f(l[b])) b = i; }); o[b].push(t); };
  top(q => q.an.up, 'Le plus de D+'); top(q => -q.an.up, 'La plus plate'); if (l.some(q => q.wild > .05) && !loops.near) top(q => q.wild, 'Le plus de chemins');
  return o;
}
function drawLoopLines() {
  sugL.clearLayers();
  loops.list.map((_, i) => i).sort((a, b) => (a === loops.on) - (b === loops.on)).forEach(i => {
    const on = i === loops.on, near = loops.near;
    if (near && !on) return; // superposées, elles deviendraient illisibles
    const l = loops.list[i].p.map(z => [z.y, z.x]);
    L.polyline(l, { color: on ? FLUO : '#fff', weight: near ? 8 : on ? 11 : 7, opacity: on ? 1 : .9, interactive: false }).addTo(sugL);
    L.polyline(l, { color: on ? LINE : '#7d8580', weight: near ? 3 : on ? 5 : 4, interactive: false }).addTo(sugL);
    L.polyline(l, { color: '#000', opacity: 0, weight: 22, bubblingMouseEvents: false }).on('click', () => loops.pick(i)).addTo(sugL);
  });
  L.marker([loops.start.y, loops.start.x], { icon: dot('st', 18), interactive: false, keyboard: false }).addTo(sugL);
}
function drawLoops() {
  if (!loops) sugL.clearLayers();
  $('p-loops').classList.toggle('got', !!loops && (loops.wait || loops.list.length > 0)); $('nl').textContent = loops && loops.list.length || ''; $('sugs').textContent = loops ? loops.text : ''; $('sugu').hidden = !loops || !loops.list.length;
  $('sugb').disabled = !!(loops && loops.wait); $('sugb').textContent = !loops ? 'Proposer des boucles' : loops.wait ? 'Recherche…' : loops.list.length ? 'En proposer d’autres' : 'Réessayer';
  if (!loops) return $('sugl').replaceChildren();
  const pick = i => { if (loops.on === i) return; loops.on = i; loops.picked = true; drawLoopLines(); $('sugl').querySelectorAll('[data-loop]').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  loops.pick = pick; drawLoopLines();
  const focus = document.activeElement && document.activeElement.dataset.loop, tags = loops.wait ? [] : loopTags(loops.list);
  $('sugl').replaceChildren(...loops.list.map((q, i) => el('li', {}, el('button', { 'data-loop': i, 'aria-pressed': i === loops.on ? 'true' : 'false', onclick: () => pick(i), ondblclick: useLoop },
    el('span', { class: 'x' }, el('b', {}, km(q.an.total)), el('span', {}, q.an.z ? nf(q.an.up) + ' m D+' : 'D+ inconnu')),
    el('span', { class: 'd' }, q.far ? `${plural(q.climbs, 'montée')}, à ${nf(Math.ceil(q.far / 50) * 50)} m du départ au plus${q.back ? `, ${plural(q.back, 'demi-tour')}` : ''}` : (q.wild > .005 ? nf(q.wild * 100) + ' % de chemins' : 'tout bitume') + (q.over > .15 ? `, ${nf(q.over * 100)} % sur ses pas` : '')),
    ...(tags[i] || []).map(t => el('em', {}, t)), q.an.z ? spark(q.an) : null))),
    ...Array.from({ length: loops.wait ? Math.max(0, 4 - loops.list.length) : 0 }, () => el('li', { class: 'sk' })));
  if (focus != null) { const e = $('sugl').querySelector(`[data-loop="${focus}"]`); if (e) e.focus(); }
}
function useLoop() {
  if (!loops || !loops.list.length) return; // possible avant la fin de la recherche, qui s'arrête alors
  const next = slice(loops.list[loops.on].c, loops.mode, 800, 10), n = st.wps[0].name, title = $('name').value, had = named;
  if (n) next.wps[0].name = n;
  if (st.segs.length) { fresh(); $('name').value = title; named = had; }
  commit(next); fit();
}
$('sugu').onclick = useLoop; $('sugb').onclick = () => suggest();
function saveLoopPrefs() { store.set('sug', { k: $('km').value, r: radio('relief'), f: $('sugf').value, o: $('sugo').value, a: $('suga').checked, m: radio('forme'), z: radio('zone'), t: $('sugt').checked }); }
function loopForm() {
  const h = radio('forme') === 'hood', o = [h || $('sugo').value === 'any' ? '' : $('sugo').selectedOptions[0].text, $('sugf').value === 'any' ? '' : $('sugf').selectedOptions[0].text].filter(Boolean);
  $('rz').hidden = !h; $('ro').hidden = h; $('mores').textContent = o.join(', ');
  $('shapet').textContent = h ? $('sugt').checked ? `Reste autour du départ. Les demi-tours sont permis${radio('relief') === 'hilly' ? ' pour gagner plus de dénivelé' : ''}.` : 'Reste autour du départ, repasse dans les mêmes rues s’il le faut, et évite les demi-tours.' : 'S’éloigne et revient par un autre chemin.';
  document.querySelectorAll('[data-km]').forEach(b => b.setAttribute('aria-pressed', b.dataset.km === $('km').value.trim()));
}
{
  const o = store.get('sug', {});
  $('km').value = o.k || '10'; setRadio('relief', o.r || 'any'); $('sugf').value = o.f || 'any'; $('sugo').value = o.o || 'any'; $('suga').checked = o.a !== false; $('sugt').checked = !!o.t; setRadio('forme', o.m === 'hood' ? 'hood' : 'loop'); setRadio('zone', o.z || '600'); loopForm();
}
// Changer un critère relance la recherche si un départ est posé
const again = () => { loopForm(); saveLoopPrefs(); if (st.wps.length && (loops || !st.segs.length)) suggest({ still: true }); };
document.querySelectorAll('[name=forme]').forEach(e => e.onchange = () => { if (radio('forme') === 'hood' && radio('relief') === 'any') setRadio('relief', 'hilly'); again(); });
document.querySelectorAll('[name=relief],[name=zone],#sugf,#sugo,#sugt').forEach(e => e.onchange = again);
document.querySelectorAll('[data-km]').forEach(b => b.onclick = () => { $('km').value = b.dataset.km; again(); });
$('km').oninput = loopForm; $('km').onkeydown = e => { if (e.key === 'Enter') suggest(); }; $('suga').onchange = saveLoopPrefs;

// Nouvelle sortie depuis un lieu. Un tracé en cours non enregistré est gardé dans les brouillons.
function startAt(x, y, { name = '', still = false, force = false } = {}) {
  if (st.wps.length) fresh();
  add(x, y, name ? { name } : {});
  if (name) { $('name').value = name; named = true; remember({ x, y, name }); }
  else { const me = id; Svc.nameAt(x, y).then(n => { if (n && me === id && !named) { $('name').value = n; save(); } }, () => {}); }
  if ((force || $('suga').checked) && target()) suggest({ still });
}
function remember(p) { store.set('recent', [p, ...store.get('recent', []).filter(q => q.name !== p.name)].slice(0, 4)); }

/* ---------- Enregistrement ---------- */
// Un tracé reste un brouillon jusqu'à « Enregistrer ». Les brouillons survivent à une fermeture.
let saveT;
const title = () => $('name').value.trim() || TITLE;
const list = () => store.get('list', []);
const inLib = () => list().some(q => q.id === id);
const pack = s => { const r = (q, n) => q == null ? null : +q.toFixed(n); return { wps: s.wps, segs: s.segs.map(q => ({ ...q, coords: q.coords.map(c => [r(c[0], 6), r(c[1], 6), r(c[2], 1), c[3] || 0]) })) }; };
const card = () => ({ id, name: title(), km: an.total / 1000, up: an.up, at: Date.now() });
function drawState() {
  const has = st.segs.length > 0, u = dirty && has;
  $('state').textContent = u ? 'Brouillon' : has && inLib() ? 'Enregistré' : ''; $('state').className = 'ed' + (u ? ' u' : ''); $('sav').disabled = !u;
}
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 400); drawState(); }
function flush() {
  clearTimeout(saveT);
  if (dirty && st.segs.length) store.set('draft', { ...card(), named, ...pack(st) });
  else { store.del('draft'); if (inLib() && st.segs.length) store.set('t.' + id, pack(st)); }
}
function keep() {
  if (!st.segs.length) return;
  store.set('t.' + id, pack(st)); store.set('list', [card(), ...list().filter(q => q.id !== id)]);
  dirty = false; named = true; flush(); drawState(); Net.persist(); say(`« ${title()} » est enregistré.`, 3000);
}
$('sav').onclick = keep;
// Sur téléphone, la page peut être fermée sans prévenir dès qu'elle passe en arrière-plan
const bye = () => { flush(); store.sync(); };
addEventListener('pagehide', bye); document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); });
$('name').oninput = () => { named = true; if (st.segs.length) dirty = true; save(); };
$('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
// Remplace le tracé affiché ; un brouillon en cours rejoint la liste des brouillons
function reset(s, i, n, o = {}) {
  if (dirty && st.segs.length && !o.drop) store.set('drafts', [{ ...card(), named, ...pack(st) }, ...store.get('drafts', []).filter(d => d.id !== id)].slice(0, 5));
  closeLoops(); clearPois(); clearRange(); clearTimeout(saveT); map.closePopup();
  st = s; id = i; sync(); dirty = !!o.dirty; named = !!o.named; past = []; future = []; hov = null; eleFail = false; allSteps = false; cursor.remove(); $('name').value = n;
}
function fresh() { reset({ wps: [], segs: [] }, uid(), TITLE); refresh(); }
function openTrack(i) {
  const t = store.get('t.' + i), e = list().find(q => q.id === i);
  if (!t) return say('Ce tracé est introuvable sur cet appareil.');
  if (i === id && st.segs.length) { setView('edit'); tab('route'); refresh(); return fit(); }
  reset(t, i, e ? e.name : TITLE, { named: true }); setView('edit'); tab('route'); refresh(); fit(); pump();
}
function openDraft(d) {
  store.set('drafts', store.get('drafts', []).filter(q => q.id !== d.id));
  reset({ wps: d.wps, segs: d.segs }, d.id, d.name, { dirty: true, named: d.named }); setView('edit'); tab('route'); refresh(); fit(); pump();
}

/* ---------- Accueil : la carte, tes tracés et la recherche ---------- */
let view = 'home', tracks = [];
function setView(v) {
  if (v === view) return;
  view = v; document.body.dataset.view = v; libL.clearLayers(); Sheet.set('half'); map.invalidateSize({ pan: false }); // la carte change de hauteur : le cadrage qui suit doit le savoir
  if (v === 'home') { closeLoops(); clearPois(); setDraw(false); map.closePopup(); flush(); drawHome(); if (Sheet.phone.matches && pts.length > 1) fit(); }
  drawMap(); drawProfile(); status();
}
function thumb(t) {
  const s = document.createElementNS(SVG, 'svg'), c = t ? t.segs.flatMap(q => q.coords) : [];
  s.setAttribute('viewBox', '0 0 64 44'); s.setAttribute('aria-hidden', 'true'); if (c.length < 2) return s;
  const k = Math.cos(c[0][1] * Math.PI / 180), X = c.map(q => q[0] * k), Y = c.map(q => -q[1]);
  const mm = a => a.reduce((m, x) => [Math.min(m[0], x), Math.max(m[1], x)], [Infinity, -Infinity]), [x0, x1] = mm(X), [y0, y1] = mm(Y);
  const f = Math.min(48 / ((x1 - x0) || 1e-9), 30 / ((y1 - y0) || 1e-9)), step = Math.max(1, Math.floor(c.length / 120));
  const P = i => [(32 + (X[i] - (x0 + x1) / 2) * f).toFixed(1), (22 + (Y[i] - (y0 + y1) / 2) * f).toFixed(1)];
  let d = 'M' + P(0); for (let i = step; i < c.length; i += step) d += 'L' + P(i); d += 'L' + P(c.length - 1);
  const p = document.createElementNS(SVG, 'path'), o = document.createElementNS(SVG, 'circle'), a = P(0);
  p.setAttribute('d', d); o.setAttribute('cx', a[0]); o.setAttribute('cy', a[1]); o.setAttribute('r', 2.5); s.append(p, o); return s;
}
function drawHome() {
  libL.clearLayers();
  const cur = dirty && st.segs.length ? [{ ...card(), named, wps: st.wps, segs: st.segs, live: true }] : [];
  const drafts = [...cur, ...store.get('drafts', []).filter(d => d.id !== id || !cur.length)];
  tracks = [...drafts.map(d => ({ d, t: d, draft: true })), ...list().filter(q => !cur.length || q.id !== id).map(d => ({ d, t: store.get('t.' + d.id) }))];
  const saved = list().length, q = saved > 6 ? flat($('libq').value.trim()) : ''; $('libq').hidden = saved <= 6;
  const shown = tracks.filter(k => !q || flat(k.d.name).includes(q));
  $('libe').hidden = shown.length > 0; $('libe').textContent = q ? 'Aucun tracé à ce nom.' : 'Rien pour l’instant. Les tracés que tu enregistres apparaissent ici et sur la carte.';
  const lines = new Map();
  const hi = (k, on) => { const l = lines.get(k); if (l) l.forEach((q, i) => { q.setStyle({ weight: (i ? 3 : 7) + (on ? 3 : 0) }); if (on) q.bringToFront(); }); };
  $('lib').replaceChildren(...shown.map(k => {
    const go = () => k.d.live ? (setView('edit'), tab('route'), refresh(), fit()) : k.draft ? openDraft(k.d) : openTrack(k.d.id);
    const li = el('li', { onmouseenter: () => hi(k, true), onmouseleave: () => hi(k, false) },
      el('button', { class: 'open', onclick: go, onfocus: () => hi(k, true), onblur: () => hi(k, false) }, thumb(k.t), el('span', {}, el('b', {}, k.d.name), el('small', {}, `${km(k.d.km * 1000)}, ${nf(k.d.up)} m D+`)), k.draft ? el('em', {}, 'Brouillon') : null),
      k.draft ? null : el('button', { class: 't sm more', 'aria-label': 'Dupliquer ' + k.d.name, 'data-tip': 'Dupliquer', onclick: () => copyTrack(k.d) }, icon('copy')),
      el('button', { class: 't sm more', 'aria-label': 'Supprimer ' + k.d.name, 'data-tip': 'Supprimer', onclick: () => dropTrack(k) }, icon('trash-2')));
    const c = k.t && k.t.segs.flatMap(s => s.coords);
    if (c && c.length > 1) {
      const step = Math.max(1, Math.floor(c.length / 400)), l = c.filter((_, i) => i % step === 0 || i === c.length - 1).map(p => [p[1], p[0]]);
      lines.set(k, [[FLUO, 7], [LINE, 3]].map(([color, weight], i) => L.polyline(l, { color, weight, dashArray: i && k.draft ? '6 6' : null, interactive: false }).addTo(libL)));
      const name = () => el('span', {}, k.d.name);
      L.polyline(l, { color: '#000', opacity: 0, weight: 18, bubblingMouseEvents: false }).bindTooltip(name, { sticky: true }).on('mouseover', () => hi(k, true)).on('mouseout', () => hi(k, false)).on('click', go).addTo(libL);
      L.marker(l[0], { icon: dot('st', 14), keyboard: false, bubblingMouseEvents: false }).bindTooltip(name).on('click', go).addTo(libL);
    }
    return li;
  }));
  $('recent').replaceChildren(...store.get('recent', []).map(p => el('button', { class: 'chip', onclick: () => { map.setView([p.y, p.x], 14); startAt(p.x, p.y, { name: p.name }); } }, icon('history'), el('span', {}, p.name))));
}
function copyTrack(d) { const n = uid(); store.set('t.' + n, store.get('t.' + d.id)); const l = list(), i = l.findIndex(q => q.id === d.id); l.splice(i, 0, { ...d, id: n, name: d.name + ', copie', at: Date.now() }); store.set('list', l); drawHome(); }
function dropTrack(k) {
  const { d } = k, back = f => say(`« ${d.name} » est supprimé.`, 9000, 'Annuler', () => { f(); drawHome(); });
  if (k.d.live) { const old = { ...d, live: undefined, ...pack(st) }; reset({ wps: [], segs: [] }, uid(), TITLE, { drop: true }); refresh(); back(() => store.set('drafts', [old, ...store.get('drafts', [])])); }
  else if (k.draft) { const l = store.get('drafts', []); store.set('drafts', l.filter(q => q.id !== d.id)); back(() => store.set('drafts', l)); }
  else {
    const l = list(), t = store.get('t.' + d.id); store.set('list', l.filter(q => q.id !== d.id)); store.del('t.' + d.id);
    if (d.id === id) { reset({ wps: [], segs: [] }, uid(), TITLE, { drop: true }); refresh(); }
    back(() => { store.set('t.' + d.id, t); store.set('list', l); });
  }
  drawHome();
}
$('libq').oninput = drawHome;
$('gohome').onclick = () => setView('home'); $('hs').onclick = $('findb').onclick = $('ef').onclick = $('addstep').onclick = () => openCmd();
const newTrack = () => { fresh(); setView('edit'); tab('route'); Sheet.set('peek'); };
function fit() { fitTo(loops && loops.list.length ? loops.list.flatMap(q => q.p.map(z => [z.y, z.x])) : pts.map(p => [p.y, p.x])); }

/* ---------- Fichiers et envoi ---------- */
async function load(f) {
  let g; try { g = Core.parse(await f.text()); } catch {}
  if (!g) return say('Aucun tracé lisible dans ce fichier. Choisis un fichier .gpx.');
  reset(slice(g.coords, 'import', 500, 30), uid(), g.name || f.name.replace(/\.gpx$/i, ''), { dirty: true, named: true });
  setView('edit'); tab('route'); refresh(); fit(); elevations();
}
$('file').onchange = e => { const f = e.target.files[0]; if (f) load(f); e.target.value = ''; }; $('imp').onclick = () => $('file').click();
const files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); document.body.classList.add('drop'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); document.body.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) load(f); });
const fileName = () => (title().replace(/[^\p{L}\p{N}._-]+/gu, ' ').trim() || 'trace') + '.gpx';
const gpxText = () => Core.gpx(title(), pts, [...st.wps.map((w, i) => ({ ...w, i })).filter(w => (w.name || w.type) && !(w.i === 0 && !w.type)).map(w => ({ x: w.x, y: w.y, name: wpLabel(w.i), sym: SYM[w.type] })), ...pois.map(p => ({ ...p, sym: Svc.KINDS[p.kind].sym }))]);
const saveGpx = () => { Share.download(fileName(), gpxText()); say(`« ${fileName()} » est téléchargé.`); };
$('exp').onclick = saveGpx;
$('shg').hidden = !Share.canFile(); $('shg').lastChild.textContent = touch ? 'Envoyer le GPX vers une app' : 'Envoyer le GPX, par AirDrop par exemple';
$('shl').lastChild.textContent = touch && navigator.share ? 'Envoyer un lien' : 'Copier le lien';
let url = '', urlRun = 0;
const shared = () => ({ name: title(), line: pts.map(p => [p.x, p.y]), marks: st.wps.map((w, i) => ({ ...w, i })).filter(w => (w.name || w.type) && !(w.i === 0 && !w.type)).map(w => [w.x, w.y, w.name || '', w.type || '']) });
// Le lien est préparé dès l'ouverture : iOS exige que le partage suive le toucher sans attendre
$('sndp').addEventListener('toggle', async e => {
  $('sndt').textContent = ''; const run = ++urlRun; url = ''; $('qrw').hidden = true; $('shl').disabled = true;
  if (e.newState !== 'open') return;
  const t = shared(), full = await Share.link(t), small = touch ? '' : await Share.link(t, 1500);
  if (run !== urlRun) return;
  url = full; $('shl').disabled = false;
  if (small) { try { $('qrc').replaceChildren(Share.qr(small)); $('qrw').hidden = false; } catch {} }
});
$('shg').onclick = async () => { if (await Share.sheet({ files: [Share.file(fileName(), gpxText())] }) === 'erreur') $('sndt').textContent = 'Envoi impossible ici. Télécharge le GPX, puis ouvre-le depuis Fichiers.'; };
$('shl').onclick = async () => {
  if (touch && navigator.share) { if (await Share.sheet({ title: title(), url }) !== 'erreur') return; }
  try { await navigator.clipboard.writeText(url); $('sndt').textContent = 'Lien copié. Il contient tout le tracé.'; } catch { $('sndt').textContent = 'Copie impossible. Autorise l’accès au presse-papiers.'; }
};
$('shd').onclick = () => { $('sndp').hidePopover(); saveGpx(); };
// Tracé reçu par un lien : ouvert comme brouillon, à enregistrer si on veut le garder
async function receive() {
  if (!location.hash.startsWith('#t=')) return;
  let t = null; try { t = await Share.open(location.hash); } catch {}
  history.replaceState(null, '', location.pathname + location.search);
  if (!t) return say('Ce lien de tracé est incomplet. Demande qu’on te le renvoie.');
  let s = slice(t.line, 'import', 500, 30);
  for (const [x, y, name, type] of t.marks) {
    const p = Core.track(s.segs); let best = Infinity, d = 0;
    for (const q of p) { const e = Core.dist([q.x, q.y], [x, y]); if (e < best) { best = e; d = q.d; } }
    const r = split(s, d); r.wps[r.i] = { ...r.wps[r.i], ...(name ? { name } : {}), ...(TYPES[type] ? { type } : {}) }; s = { wps: r.wps, segs: r.segs };
  }
  reset(s, uid(), t.name || TITLE, { dirty: true, named: !!t.name });
  setView('edit'); tab('route'); refresh(); fit(); elevations(); say('Tracé reçu. Enregistre-le pour le garder.', 9000, 'Enregistrer', keep);
}
addEventListener('hashchange', receive);

/* Sauvegarde complète dans un fichier, pour changer d'appareil ou se protéger d'un effacement */
$('bks').onclick = async () => {
  flush(); const data = {}; for (const k of store.keys()) if (/^(t\.|list$|drafts$|draft$)/.test(k)) data[k] = store.get(k);
  const name = `sente-sauvegarde-${new Date().toLocaleDateString('fr-CA')}.json`, text = JSON.stringify({ outil: 'sente', version: 1, data });
  Share.download(name, text, 'application/json'); say('Sauvegarde téléchargée. Range-la dans un endroit sûr.');
};
$('bkr').onclick = () => $('bkf').click();
$('bkf').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()).data; } catch {}
  const l = d && Array.isArray(d.list) ? d.list.filter(q => q && typeof q.id === 'string' && d['t.' + q.id] && Array.isArray(d['t.' + q.id].segs)) : null;
  if (!l) return say('Ce fichier n’est pas une sauvegarde de l’outil.');
  const now = new Set(list().map(q => q.id)), add = l.filter(q => !now.has(q.id));
  add.forEach(q => store.set('t.' + q.id, d['t.' + q.id])); store.set('list', [...list(), ...add]);
  if (Array.isArray(d.drafts)) { const k = new Set(store.get('drafts', []).map(q => q.id)); store.set('drafts', [...store.get('drafts', []), ...d.drafts.filter(q => q && Array.isArray(q.segs) && !k.has(q.id))].slice(0, 5)); }
  drawHome(); say(add.length ? `${plural(add.length, 'tracé')} restauré${add.length > 1 ? 's' : ''}.` : 'Tous ces tracés étaient déjà là.');
};
if (ios) { $('file').removeAttribute('accept'); $('bkf').removeAttribute('accept'); } // iOS grise les fichiers .gpx quand on filtre

/* Ma position */
let me = null, watch = null;
function locate(then) {
  if (!navigator.geolocation) return say('Ce navigateur ne donne pas la position.');
  if (me && me.at > Date.now() - 20000) return then(me);
  working = 'Recherche de ta position…'; status();
  navigator.geolocation.getCurrentPosition(p => { working = ''; status(); seen(p); then(me); if (watch == null) watch = navigator.geolocation.watchPosition(seen, () => {}, { enableHighAccuracy: true, maximumAge: 5000 }); },
    e => { working = ''; say(e.code === 1 ? 'Position refusée. Autorise-la dans les réglages de ton navigateur.' : 'Position introuvable. Réessaie à l’extérieur.'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
}
function seen(p) {
  const { longitude: x, latitude: y, accuracy: r } = p.coords, old = me; me = { x, y, at: Date.now() };
  if (old && old.dot) { me.dot = old.dot; me.ring = old.ring; me.dot.setLatLng([y, x]); me.ring.setLatLng([y, x]).setRadius(r); return; }
  me.ring = L.circle([y, x], { radius: r, stroke: false, fillColor: '#1f7fd1', fillOpacity: .14, interactive: false }).addTo(map);
  me.dot = L.circleMarker([y, x], { radius: 7, color: '#fff', weight: 3, fillColor: '#1f7fd1', fillOpacity: 1, interactive: false }).addTo(map);
}
const lookAt = (x, y, z) => { const p = map.project([y, x], z); p.y += under() / 2; map.setView(map.unproject(p, z), z); };
$('loc').onclick = () => locate(m => { lookAt(m.x, m.y, Math.max(15, map.getZoom())); if (view === 'home') say('Tu es ici.', 8000, 'Partir d’ici', () => startAt(m.x, m.y)); });
$('here').onclick = () => locate(m => { lookAt(m.x, m.y, 14); startAt(m.x, m.y); });
$('homet').textContent = `Ou ${tap.toLowerCase()} la carte : des boucles te sont proposées aussitôt.`;
// Conseil d'installation, seulement dans Safari sur iPhone et tant qu'il n'est pas masqué
$('a2hs').hidden = !ios || navigator.standalone || matchMedia('(display-mode:standalone)').matches || store.get('a2hs', false);
$('a2hsx').onclick = () => { store.set('a2hs', true); $('a2hs').hidden = true; };
Net.onSaveError = () => say('Enregistrement impossible sur cet appareil. Exporte ton GPX pour ne rien perdre.', 12000);

/* ---------- Commandes ---------- */
const mac = /Mac|iPhone|iPad/.test(navigator.platform), keyText = k => k.replace('mod', mac ? '⌘' : 'Ctrl').replace('⇧', mac ? '⇧' : 'Maj');
const flat = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
document.querySelectorAll('.mk').forEach(k => k.textContent = keyText('mod K')); document.querySelectorAll('[data-key]').forEach(e => e.dataset.key = keyText(e.dataset.key));
const inEdit = () => view === 'edit', has = () => inEdit() && st.segs.length > 0, ready = () => has() && !st.segs.some(s => s.status === 'todo');
const setMode = m => () => { setRadio('mode', m); store.set('mode', m); };
// [groupe, nom, touche, icône, action, disponible ?]
const ACTIONS = [
  ['Tracé', 'Enregistrer', 'mod S', 'save', keep, () => has() && dirty],
  ['Tracé', 'Exporter le GPX', 'E', 'download', () => $('exp').click(), ready],
  ['Tracé', 'Partager le tracé', 'M', 'share', () => $('sndp').showPopover(), ready],
  ['Tracé', 'Proposer des boucles', 'O', 'route', () => suggest(), () => inEdit() && st.wps.length > 0],
  ['Tracé', 'Aller-retour', 'A', 'repeat-2', outAndBack, ready],
  ['Tracé', 'Fermer la boucle', 'B', 'repeat', closeLoop, ready],
  ['Tracé', 'Inverser le sens', 'I', 'arrow-left-right', reverse, ready],
  ['Tracé', 'Annuler', 'mod Z', 'undo-2', undo, () => inEdit() && past.length > 0],
  ['Tracé', 'Rétablir', 'mod ⇧ Z', 'redo-2', redo, () => inEdit() && future.length > 0],
  ['Tracé', 'Tout effacer', '', 'trash-2', () => { commit({ wps: [], segs: [] }); tab('route'); say('Tracé effacé.', 6000, 'Annuler', undo); }, () => inEdit() && st.wps.length > 0],
  ['Dessin', 'Suivre les sentiers', 'S', 'mountain', setMode('trail')],
  ['Dessin', 'Suivre les routes', 'R', 'route', setMode('road')],
  ['Dessin', 'Ligne droite', 'L', 'spline', setMode('free')],
  ['Dessin', 'Dessiner à main levée', 'D', 'pencil', () => setDraw(!drawing)],
  ['Affichage', 'Voir tout le tracé', 'F', 'maximize', fit, () => has() || !!loops],
  ['Affichage', 'Afficher ou masquer le profil', 'P', 'panel-bottom', () => fold(!$('profw').classList.contains('shut')), has],
  ['Affichage', 'Changer de thème', '', 'sun-moon', () => setTheme(root.classList.contains('dark') ? 'light' : 'dark')],
  ['Affichage', 'Raccourcis clavier', '?', 'keyboard', () => $('help').showModal()],
  ['Navigation', 'Revenir à l’accueil', 'H', 'arrow-left', () => setView('home'), inEdit],
  ['Navigation', 'Nouveau tracé', 'N', 'plus', newTrack],
  ['Navigation', 'Importer un GPX', '', 'upload', () => $('file').click()],
];
const run = name => { const a = ACTIONS.find(x => x[1] === name); if (!a[5] || a[5]()) a[4](); };
for (const [i, n] of [['back', 'Aller-retour'], ['loop', 'Fermer la boucle'], ['rev', 'Inverser le sens'], ['undo', 'Annuler'], ['redo', 'Rétablir'], ['clear', 'Tout effacer'], ['fit', 'Voir tout le tracé'], ['draw', 'Dessiner à main levée'], ['pt', 'Afficher ou masquer le profil'], ['helpb', 'Raccourcis clavier']]) $(i).onclick = () => run(n);
$('tools').append(...[['back', 'Aller-retour', 'repeat-2'], ['loop', 'Fermer la boucle', 'repeat'], ['rev', 'Inverser le sens', 'arrow-left-right'], ['clear', 'Tout effacer', 'trash-2']].map(([i, n, ic]) => el('button', { onclick: () => $(i).click() }, icon(ic), n)));

/* Palette : lieux et actions */
const cmd = $('cmd'), q = $('q'), res = $('res');
let cmdT, cmdN = 0, cur = 0, found = [], note = '';
function openCmd() { if (cmd.open) return; q.value = ''; found = []; note = ''; cmdN++; cur = 0; cmd.showModal(); drawCmd(); }
function drawCmd() {
  const t = flat(q.value.trim()), out = []; let n = 0;
  const row = (o) => { const x = n++; const li = el('li', { role: 'option', id: 'o' + x, onmousemove: () => { if (cur !== x) { cur = x; mark(); } }, onclick: () => choose(o.f) }, icon(o.i), el('span', {}, o.t), o.s ? el('small', {}, o.s) : null, o.alt ? el('button', { tabindex: -1, onclick: e => { e.stopPropagation(); choose(o.alt); } }, 'Ajouter au tracé') : null, o.k ? el('kbd', {}, keyText(o.k)) : null); li._f = o.f; li._alt = o.alt; return li; };
  const head = h => out.push(el('li', { class: 'h', role: 'presentation' }, h));
  if (note) head(note);
  const editing = inEdit() && st.wps.length > 0;
  const place = p => ({ t: p.name, s: p.where, i: p.old ? 'history' : 'map-pin', f: () => { map.setView([p.y, p.x], 14); startAt(p.x, p.y, { name: p.name.slice(0, 60) }); }, alt: editing ? () => { const n = st; addBest({ x: p.x, y: p.y, name: p.name.slice(0, 60) }); if (st !== n) map.panTo([p.y, p.x]); } : null });
  const places = found.length ? found : t ? [] : store.get('recent', []).map(p => ({ ...p, old: true }));
  if (places.length) { head(editing ? 'Nouvelle sortie depuis ce lieu' : 'Partir de'); out.push(...places.map(p => row(place(p)))); }
  const acts = ACTIONS.filter(a => (!a[5] || a[5]()) && flat(a[1]).includes(t));
  for (const g of [...new Set(acts.map(a => a[0]))]) { head(g); out.push(...acts.filter(a => a[0] === g).map(a => row({ t: a[1], k: a[2], i: a[3], f: a[4] }))); }
  if (!n && !note) head('Aucun résultat. Écris au moins 3 lettres pour chercher un lieu.');
  res.replaceChildren(...out); cur = Math.max(0, Math.min(cur, n - 1)); mark();
}
const options = () => res.querySelectorAll('[role=option]');
function mark(scroll) { const l = options(); l.forEach((e, i) => e.setAttribute('aria-selected', i === cur)); q.setAttribute('aria-activedescendant', l.length ? 'o' + cur : ''); if (scroll && l[cur]) l[cur].scrollIntoView({ block: 'nearest' }); }
function choose(f) { cmd.close(); f(); }
q.oninput = () => {
  clearTimeout(cmdT); const t = q.value.trim(), n = ++cmdN; cur = 0; found = []; note = t.length < 3 ? '' : 'Recherche des lieux…'; drawCmd();
  if (t.length < 3) return;
  cmdT = setTimeout(async () => {
    let l = null; try { l = await Svc.places(t); } catch {}
    if (n !== cmdN) return;
    note = !l ? 'Recherche de lieux indisponible. Réessaie dans un instant.' : l.length ? '' : 'Aucun lieu trouvé en France.'; found = l || []; drawCmd();
  }, 280);
};
q.onkeydown = e => {
  const l = options();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.length) { cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; mark(true); } }
  else if (e.key === 'Enter') { e.preventDefault(); const o = l[cur]; if (o) choose(e.shiftKey && o._alt || o._f); }
};
for (const d of [cmd, $('help')]) d.addEventListener('click', e => { if (e.target === d) d.close(); });
$('helpx').onclick = () => $('help').close();
$('keys').append(...[...new Set(ACTIONS.map(a => a[0]))].map(g => el('div', {}, el('h3', {}, g), ...ACTIONS.filter(a => a[0] === g && a[2]).map(a => el('p', {}, el('dt', {}, a[1]), el('dd', {}, el('kbd', {}, keyText(a[2])))))))
  , el('div', {}, el('h3', {}, 'Sur la carte'), ...[['Lieux et actions', 'mod K'], ['Ajouter un point', 'Clic'], ['Dévier le tracé', 'Glisser'], ['Retirer le dernier point', mac ? '⌫' : 'Retour'], ['Cacher le tracé', 'X appuyé']].map(([a, b]) => el('p', {}, el('dt', {}, a), el('dd', {}, el('kbd', {}, keyText(b)))))));

/* Onglets, réglages, clavier */
function tab(n) { for (const k of ['route', 'loops']) { const on = k === n; $('t-' + k).setAttribute('aria-selected', on); $('t-' + k).tabIndex = on ? 0 : -1; $('p-' + k).hidden = !on; } }
for (const k of ['route', 'loops']) {
  // Ouvrir Boucles avec un simple départ lance la recherche ; revenir à Parcours réaffiche le tracé
  $('t-' + k).onclick = () => { tab(k); if (k === 'loops' && !loops && st.wps.length === 1 && $('suga').checked) suggest({ still: true }); if (k === 'route' && loops && st.segs.length) { closeLoops(); refresh(); } };
  $('t-' + k).onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const o = k === 'route' ? 'loops' : 'route'; tab(o); $('t-' + o).focus(); } };
}
function setTheme(t) { store.set('theme', t); if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t; $('theme').value = t; theme(); drawProfile(); }
$('theme').value = store.get('theme', 'auto'); $('theme').onchange = () => setTheme($('theme').value);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { theme(); drawProfile(); });
new MutationObserver(() => { theme(); drawProfile(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
$('tint').value = tint; $('tint').onchange = () => { tint = $('tint').value; store.set('tint', tint); drawMap(); drawProfile(); };
setRadio('mode', store.get('mode', 'trail')); document.querySelectorAll('[name=mode]').forEach(r => r.onchange = () => { store.set('mode', mode()); r.blur(); });
{ const o = store.get('prefs', {}); $('tech').value = store.get('tech', 'T3'); $('flat').checked = !!o.flat; $('short').checked = !!o.short; }
const drawPrefs = () => $('prefb').classList.toggle('on', $('flat').checked || $('short').checked || $('tech').value !== 'T3');
for (const k of ['tech', 'flat', 'short']) $(k).onchange = () => { store.set('tech', $('tech').value); store.set('prefs', { flat: $('flat').checked, short: $('short').checked }); drawPrefs(); };
drawPrefs();
$('again').onclick = () => { $('prefp').hidePopover(); commit({ wps: st.wps.map(w => ({ ...w })), segs: st.segs.map((s, i) => s.mode === 'import' || s.mode === 'free' ? s : seg(st.wps[i], st.wps[i + 1], s.mode)) }); };

const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !/radio|checkbox/.test(e.target.type);
addEventListener('keydown', e => {
  const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (c && k === 'k') { e.preventDefault(); cmd.open ? cmd.close() : openCmd(); return; }
  if (cmd.open || $('help').open) return;
  if (c && k === 's') { e.preventDefault(); run('Enregistrer'); return; }
  if (typing(e)) return;
  if (c && k === 'z') { e.preventDefault(); run(e.shiftKey ? 'Rétablir' : 'Annuler'); return; }
  if (c && k === 'y') { e.preventDefault(); run('Rétablir'); return; }
  if (c || e.altKey) return;
  if (k === 'escape') { if (popupOpen()) map.closePopup(); else if (drawing) setDraw(false); else if (sel) { clearRange(); drawProfile(); } else if (loops && st.segs.length) { closeLoops(); tab('route'); refresh(); } return; }
  if (k === 'enter' && loops && !loops.wait && loops.list.length && (e.target === document.body || e.target === $('map') || e.target.dataset.loop != null)) { e.preventDefault(); return useLoop(); }
  if (k === 'x' && !e.repeat) { for (const l of [lines, kms, marks]) l.remove(); return; }
  if ((k === 'backspace' || k === 'delete') && inEdit() && st.wps.length) { e.preventDefault(); return removeWp(st.wps.length - 1); }
  const a = ACTIONS.find(x => x[2].toLowerCase() === k); if (a && !e.repeat) { e.preventDefault(); run(a[1]); }
});
const unhide = () => { for (const l of [lines, kms, marks]) l.addTo(map); };
addEventListener('keyup', e => { if (e.key.toLowerCase() === 'x') unhide(); }); addEventListener('blur', unhide);

/* ---------- Ouverture ---------- */
if (document.fonts) document.fonts.ready.then(drawProfile);
(bases[store.get('base', '')] || bases['Plan IGN']).addTo(map).bringToBack();
$('profw').classList.toggle('shut', store.get('shut', false)); $('pt').setAttribute('aria-expanded', !store.get('shut', false));
{
  const d = store.get('draft');
  if (d && d.segs && d.segs.length) { st = { wps: d.wps, segs: d.segs }; id = d.id; dirty = true; named = d.named !== false; $('name').value = d.name; } else $('name').value = TITLE;
  refresh(); pump(); drawHome(); status(); Sheet.set('half', true); receive();
  if (kept === false) say('Ce navigateur bloque la sauvegarde. Exporte tes tracés pour les garder.', 9000);
}
window.newVersion = load => say('Une nouvelle version est prête.', 20000, 'Charger', () => { bye(); load(); });
window.__t = { get st() { return st; }, get an() { return an; }, get pts() { return pts; }, get view() { return view; }, get loops() { return loops; }, map, get idle() { return !busy && !reading && !working; } };
};
