// Panneau coulissant sur téléphone. Trois crans : replié, moitié, ouvert. Sur grand écran, il ne fait rien.
const Sheet = (() => {
  const phone = matchMedia('(max-width:760px)'), root = document.documentElement;
  let side, grip, at = 'half', onChange = () => {};
  const roof = () => innerHeight - 64 - (parseFloat(getComputedStyle(root).getPropertyValue('--safe-top')) || 0);
  function peek() {
    const t = [document.body.dataset.view === 'home' ? '.start .big' : '.hero', '#emptyh', '.tabs'].map(q => document.querySelector(q).getClientRects()[0]).find(Boolean), s = side.getBoundingClientRect();
    return Math.min(roof(), Math.max(104, t ? t.bottom - s.top + side.scrollTop + 18 : 0));
  }
  const size = k => k === 'full' ? roof() : k === 'half' ? Math.min(roof(), Math.max(peek(), innerHeight * .46)) : peek();
  const apply = h => root.style.setProperty('--sheet', Math.round(h) + 'px');
  function set(k, quiet) {
    at = k;
    if (!phone.matches) { root.style.removeProperty('--sheet'); return; }
    if (k !== 'full') side.scrollTop = 0;
    side.dataset.at = k; apply(size(k)); grip.setAttribute('aria-expanded', k === 'full');
    if (!quiet) onChange();
  }
  function init(f) {
    side = document.querySelector('.side'); grip = document.getElementById('grip'); onChange = f;
    let d = null;
    const down = e => { if (phone.matches && !e.button) d = { y: e.clientY, h: side.offsetHeight, t: Date.now(), on: false, id: e.pointerId }; };
    grip.addEventListener('pointerdown', down); document.querySelector('.tabs').addEventListener('pointerdown', down);
    addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      const y = d.y - e.clientY; if (!d.on && Math.abs(y) < 7) return;
      if (!d.on) { d.on = true; side.classList.add('drag'); }
      apply(Math.max(90, Math.min(roof(), d.h + y)));
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const g = d; d = null; if (!g.on) return;
      side.classList.remove('drag');
      addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, { capture: true }), 60);
      const h = side.offsetHeight, v = (g.y - e.clientY) / Math.max(1, Date.now() - g.t), all = ['peek', 'half', 'full'];
      if (Math.abs(v) > .5) return set(all[Math.max(0, Math.min(2, all.indexOf(at) + (v > 0 ? 1 : -1)))]);
      set(all.reduce((a, k) => Math.abs(size(k) - h) < Math.abs(size(a) - h) ? k : a));
    };
    const stop = e => { e.stopPropagation(); e.preventDefault(); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    grip.onclick = () => set(at === 'full' ? 'half' : at === 'half' ? 'full' : 'half');
    phone.addEventListener('change', () => set(at)); addEventListener('resize', () => set(at, true));
    set(at, true);
  }
  return { init, set, phone, get height() { return phone.matches ? parseFloat(root.style.getPropertyValue('--sheet')) || 0 : 0; }, get at() { return at; } };
})();
