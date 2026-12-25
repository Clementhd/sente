// Panneau coulissant sur téléphone. Trois crans : replié, moitié, ouvert. Sur grand écran, il ne fait rien.
// Il a toujours sa hauteur maximale et on le fait glisser avec « transform » : le navigateur n'a rien à recalculer pendant le geste.
const Sheet = (() => {
  const phone = matchMedia('(max-width:760px)'), root = document.documentElement;
  let side, grip, with_, at = 'half', shown = 0, frame = 0;
  const safe = () => parseFloat(getComputedStyle(root).getPropertyValue('--safe-top')) || 0;
  let roof = 0;
  function peek() {
    const t = [document.body.dataset.view === 'home' ? '.start .big' : '.hero', '#emptyh', '.tabs'].map(q => document.querySelector(q).getClientRects()[0]).find(Boolean), s = side.getBoundingClientRect();
    return Math.min(roof, Math.max(104, t ? t.bottom - s.top + side.scrollTop + 18 : 0));
  }
  const size = k => k === 'full' ? roof : k === 'half' ? Math.min(roof, Math.max(peek(), innerHeight * .46)) : peek();
  // Le panneau, la barre d'outils et les mentions de la carte bougent ensemble
  function move(h) {
    shown = h; if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0; const up = Math.round(shown);
      side.style.transform = `translate3d(0,${roof - up}px,0)`;
      with_.forEach(([e, x]) => { e.style.transform = `translate3d(${x},${-Math.min(up, innerHeight * .72)}px,0)`; });
    });
  }
  function clear() { cancelAnimationFrame(frame); frame = 0; shown = 0; side.style.cssText = ''; with_.forEach(([e]) => { e.style.transform = ''; }); }
  function set(k) {
    at = k; if (!side) return;
    if (!phone.matches) return clear();
    roof = innerHeight - 64 - safe(); side.style.height = roof + 'px';
    if (k !== 'full') side.scrollTop = 0;
    const h = size(k); side.dataset.at = k; side.style.setProperty('--hid', Math.round(roof - h) + 'px');
    move(h); grip.setAttribute('aria-expanded', k === 'full');
  }
  function init() {
    side = document.querySelector('.side'); grip = document.getElementById('grip');
    with_ = [[document.querySelector('.bar'), '-50%'], ...[...document.querySelectorAll('.leaflet-bottom')].map(e => [e, '0'])];
    let d = null;
    const down = e => { if (phone.matches && !e.button) d = { y: e.clientY, h: shown, t: performance.now(), on: false, id: e.pointerId }; };
    const drag = e => {
      if (!d || e.pointerId !== d.id) return;
      const y = d.y - e.clientY; if (!d.on && Math.abs(y) < 7) return;
      if (!d.on) { d.on = true; root.classList.add('drag'); }
      move(Math.max(90, Math.min(roof, d.h + y)));
    };
    const stop = e => { e.stopPropagation(); e.preventDefault(); };
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const g = d; d = null; if (!g.on) return;
      root.classList.remove('drag');
      addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, { capture: true }), 60);
      const h = shown, v = (g.y - e.clientY) / Math.max(1, performance.now() - g.t), all = ['peek', 'half', 'full'];
      if (Math.abs(v) > .5) return set(all[Math.max(0, Math.min(2, all.indexOf(at) + (v > 0 ? 1 : -1)))]);
      const s = all.map(size); set(all[s.reduce((a, x, i) => Math.abs(x - h) < Math.abs(s[a] - h) ? i : a, 0)]);
    };
    for (const e of [grip, document.querySelector('.tabs')]) { e.addEventListener('pointerdown', down); e.addEventListener('pointermove', drag); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('pointerdown', q => { try { if (phone.matches && e === grip) e.setPointerCapture(q.pointerId); } catch {} }); }
    addEventListener('pointermove', drag); addEventListener('pointerup', up);
    grip.onclick = () => set(at === 'full' ? 'half' : at === 'half' ? 'full' : 'half');
    phone.addEventListener('change', () => set(at)); addEventListener('resize', () => set(at));
    set(at);
  }
  return { init, set, phone, get height() { return phone.matches ? shown : 0; }, get at() { return at; } };
})();
