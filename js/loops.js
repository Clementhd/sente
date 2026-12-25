// Choix des points de passage pour les boucles proposées. Aucun affichage ici.
const Loops = (() => {
  const D2 = Math.PI / 180;

  /* Grandes boucles : des points en cercle. Avec un critère de relief, le terrain est sondé avant de demander des itinéraires. */
  async function wide(s, r, vias, heading, relief) {
    const c = [s.x, s.y], any = heading === 'any';
    if (relief === 'any') {
      const base = any ? Math.random() * 2 * Math.PI : heading * D2;
      return Array.from({ length: 8 }, (_, a) => Core.ring(c, base + (any ? a * 3 * Math.PI / 4 : [0, .5, -.5, .25, -.25, .75, -.75, .1][a]), r, vias));
    }
    const N = 23;
    const dirs = any ? Array.from({ length: 12 }, (_, i) => i * 30 * D2) : [-60, -40, -20, 0, 20, 40, 60].map(x => (+heading + x) * D2);
    const rings = dirs.map(d => Core.ring(c, d, r, N)), { z } = await Svc.alts([c, ...rings.flat()]);
    if (!z) return dirs.sort(() => Math.random() - .5).slice(0, 8).map(d => Core.ring(c, d, r, vias));
    const z0 = z[0], flat = relief === 'flat';
    const scored = rings.map((ring, k) => {
      const h = z.slice(1 + k * N, 1 + (k + 1) * N);
      const best = (i, f) => {
        let b = Math.floor(i * N / vias);
        for (let j = b; j < Math.floor((i + 1) * N / vias); j++) if (f(j) > f(b)) b = j;
        return b;
      };
      const climb = l => [z0, ...l.map(j => h[j]), z0].reduce((a, v, i, t) => a + (i ? Math.max(0, v - t[i - 1]) : 0), 0);
      const pick = f => Array.from({ length: vias }, (_, i) => best(i, j => f(i, j)));
      const sets = flat ? [pick((i, j) => -Math.abs(h[j] - z0))] : [0, 1].map(o => pick((i, j) => (i + o) % 2 ? -h[j] : h[j]));
      const l = sets.sort((a, b) => climb(b) - climb(a))[0];
      return { d: dirs[k], v: l.map(j => ring[j]), c: climb(l) };
    }).sort((a, b) => flat ? a.c - b.c : b.c - a.c);
    // D'abord des directions bien séparées, pour des boucles vraiment différentes
    const first = [], rest = [];
    for (const o of scored) (first.some(q => Math.cos(q.d - o.d) > .75) ? rest : first).push(o);
    return [...first, ...rest].slice(0, 8).map(o => o.v);
  }

  /* Dans le quartier : on enchaîne points bas et points hauts dans un rayon, sans interdire de repasser au même endroit, mais en repartant par un autre côté, sauf si les demi-tours sont permis (uturn). */
  async function hood(s, R, relief, uturn) {
    const N = [[s.x, s.y]];
    for (const [f, n] of [[.22, 6], [.42, 11], [.62, 17], [.82, 23], [1, 30]])
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * (i + f) / n;
        N.push([s.x + Math.sin(a) * R * f / (111195 * Math.cos(s.y * D2)), s.y + Math.cos(a) * R * f / 111195]);
      }
    const { z } = await Svc.alts(N);
    const mid = z && [...z].sort((a, b) => a - b)[N.length >> 1];
    // Distances et directions entre tous les points, calculées une seule fois
    const n = N.length, w = Math.cos(s.y * D2), far = new Float64Array(n * n), ux = new Float64Array(n * n), uy = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = (N[j][0] - N[i][0]) * w, y = N[j][1] - N[i][1], h = Math.hypot(x, y) || 1, k = i * n + j;
      far[k] = h * 111195 * (i !== j); ux[k] = x / h; uy[k] = y / h;
    }
    const d = (i, j) => far[i * n + j];
    // Cosinus de l'angle entre deux directions vues du point i : 1 quand elles se confondent
    const cos = (i, a, b) => ux[i * n + a] * ux[i * n + b] + uy[i * n + a] * uy[i * n + b];
    // Repartir vers l'endroit d'où l'on vient donne un demi-tour : 1 si la direction est libre, presque 0 sinon
    const free = (i, from, to) => uturn || from < 0 ? 1 : 1 - .97 * Math.max(0, Math.min(1, (cos(i, from, to) - .5) / .4));
    // Relief à franchir entre deux points, estimé avec les altitudes voisines de la ligne droite
    const bumps = (i, j) => {
      let sum = 0, last = z[i];
      for (const t of [.25, .5, .75, 1]) {
        let k = j, best = Infinity;
        if (t < 1) for (let m = 0; m < N.length; m++) { const w = (N[m][0] - N[i][0] - t * (N[j][0] - N[i][0])) ** 2 * .43 + (N[m][1] - N[i][1] - t * (N[j][1] - N[i][1])) ** 2; if (w < best) { best = w; k = m; } }
        sum += Math.abs(z[k] - last); last = z[k];
      }
      return sum;
    };
    const pair = (i, j) => Math.min(i, j) + '_' + Math.max(i, j);
    // Rend les points de passage pour une longueur visée ; la même graine redonne le même enchaînement
    return (goal, seed) => {
      let q = seed, cur = 0, prev = -1, len = 0, stuck = -1, dir = z && z[0] > mid ? -1 : 1;
      const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, used = {}, legs = {}, out = [], hilly = z && relief === 'hilly';
      const seen = (i, j) => (uturn ? .7 : .3) ** (legs[pair(i, j)] || 0);
      const go = b => { const k = pair(cur, b); used[b] = (used[b] || 0) + 1; legs[k] = (legs[k] || 0) + 1; out.push(b); len += d(cur, b) * 1.35; prev = cur; cur = b; };
      while (out.length < 90) {
        let b = 0, side = 0, score = 0;
        const luck = N.map(() => .55 + .45 * rnd());
        for (let j = 1; j < N.length; j++) {
          const e = d(cur, j);
          if (j === cur || e < R * .2) continue;
          const fresh = free(cur, prev, j) * (hilly ? .85 : .6) ** (used[j] || 0) * seen(cur, j) * luck[j];
          const v = fresh * (!z || relief === 'any' ? 1 / (e + R * .6) : relief === 'flat' ? 1 / ((4 + bumps(cur, j)) * (e + R)) : Math.max(0, dir * (z[j] - z[cur])) ** 1.5 / (e + 110));
          if (v > score) { score = v; b = j; side = 0; }
        }
        // En bas d'une côte, sans demi-tour permis : se décaler d'une rue ou deux, puis remonter par un autre côté
        if (hilly && !uturn && prev >= 0 && dir > 0) for (let m = 1; m < N.length; m++) {
          const e1 = d(cur, m); if (m === cur || e1 < 90 || e1 > 380 || z[m] - z[cur] > 12) continue;
          const f1 = free(cur, prev, m) * .6 ** (used[m] || 0) * seen(cur, m) * luck[m];
          for (let j = 1; j < N.length; j++) {
            const e2 = d(m, j), up = z[j] - z[m]; if (up < 8 || e2 < R * .2) continue;
            if (f1 * up ** 1.5 / (e1 + e2 + 110) <= score) continue; // ne peut pas faire mieux : inutile d'affiner
            const v = f1 * free(m, cur, j) * .85 ** (used[j] || 0) * seen(m, j) * luck[j] * up ** 1.5 / (e1 + e2 + 110);
            if (v > score) { score = v; b = j; side = m; }
          }
        }
        if (!b) { if (!hilly || stuck === cur) break; stuck = cur; dir = -dir; continue; }
        const e = (side ? d(cur, side) + d(side, b) : d(cur, b)) * 1.35;
        if (out.length && len + e + d(b, 0) * 1.35 > goal) break;
        if (side) go(side);
        go(b); dir = -dir;
      }
      return out.map(j => ({ x: N[j][0], y: N[j][1] }));
    };
  }

  /* Cherche des boucles. o : {start, km, shape, radius, relief, surface, heading, mode, tech, uturn}. onFound est appelé à chaque boucle retenue. */
  async function find(o, alive, onFound) {
    const s = o.start, D = o.km * 1000, near = o.shape === 'hood', tol = Math.min(3000, D * .4), list = [];
    const route = { mode: o.surface === 'paved' ? 'road' : o.surface === 'dirt' ? 'trail' : o.mode, tech: o.tech, flat: o.relief === 'flat', forest: o.surface === 'dirt' };
    const want = near || o.relief === 'any' && o.surface === 'any' ? 4 : 6;
    const make = near ? await hood(s, o.radius, o.relief, o.uturn) : null;
    const plans = near ? Array(6).fill(0) : await wide(s, D / (2 * Math.PI * 1.25), D > 30000 ? 5 : 3, o.heading, o.relief);
    // Complète une boucle et dit si elle mérite d'être proposée
    const judge = best => {
      const soil = Core.soils(best.p);
      best.wild = (soil[2] + soil[3]) / (best.an.total || 1);
      best.over = near ? 0 : Core.overlap(best.c);
      if (!near) return best.over < .5 && !list.some(q => Core.overlap([...q.c, ...best.c]) > .42);
      best.far = best.p.reduce((v, q) => Math.max(v, Core.dist([q.x, q.y], [s.x, s.y])), 0);
      best.climbs = Core.climbs(best.an, 15).length;
      return best.far <= o.radius * 1.5 + 150 && !list.some(q => Math.abs(q.an.total - best.an.total) < 40 && Math.abs(q.an.up - best.an.up) < 4);
    };
    let calls = 0, fail = null;
    for (let a = 0; a < plans.length && calls < 20 && list.length < want && alive() && !fail; a++) {
      const goal = D + [0, .5, -.5, .25, -.25, .75, -.75, 0][a] * tol, seed = 1 + Math.floor(Math.random() * 2e9);
      const line = near ? [] : [[s.x, s.y], ...plans[a], [s.x, s.y]];
      const length = line.reduce((v, q, i) => v + (i ? Core.dist(line[i - 1], q) : 0), 0);
      let k = near ? 1.15 : goal / (length * 1.3), best = null; // 1,3 : détour moyen des chemins par rapport à la ligne droite
      let drop = null; // points à écarter au prochain essai, parce qu'ils provoquent un demi-tour
      for (let t = 0; t < (near ? 4 : 3) && calls < 20; t++) {
        calls++;
        const via = drop ? drop : near ? make(goal * k, seed) : plans[a].map(q => ({ x: s.x + (q[0] - s.x) * k, y: s.y + (q[1] - s.y) * k }));
        let c;
        try { c = await Svc.route([s, ...via, s], route, 60000, alive); }
        catch (e) { const r = Svc.reason(e); if (r !== 'none') fail = r; break; }
        if (!alive()) return { list, fail };
        c = near && o.uturn ? Core.nub(c, 40) : Core.unspur(c); // un aller-retour exact dans une rue se retire sans rien recalculer
        if (c.length < 3) break;
        const p = Core.track([{ coords: c }]), an = Core.analyse(p), gap = Math.abs(an.total - D), back = near ? Core.turns(c) : [];
        const wrong = o.uturn ? 0 : back.length, bad = Math.max(0, gap - tol) / 100 + wrong;
        if (!best || bad < best.bad) best = { c, p, an, gap, bad, back: back.length };
        if (gap <= tol && !wrong) break;
        if (gap <= tol && judge(best)) onFound([...list, best]); // déjà utilisable : on la montre pendant qu'on l'améliore
        if (gap <= tol) {
          const closest = q => via.reduce((b, v, i) => Core.dist([v.x, v.y], [q.x, q.y]) < Core.dist([via[b].x, via[b].y], [q.x, q.y]) ? i : b, 0);
          const out = new Set(back.map(closest));
          drop = via.filter((v, i) => !out.has(i)).filter((v, i, l) => !i || v.x !== l[i - 1].x || v.y !== l[i - 1].y);
          if (drop.length < 2) break;
          continue;
        }
        drop = null;
        k *= Math.max(.4, Math.min(2, goal / an.total));
      }
      if (!best || best.gap > tol || !judge(best)) continue;
      list.push(best); onFound(list);
    }
    const by = o.relief === 'hilly' ? q => -q.an.up : o.relief === 'flat' ? q => q.an.up / q.an.total
      : o.surface === 'dirt' ? q => -q.wild : o.surface === 'paved' ? q => q.wild : q => q.gap;
    return { list: list.sort((a, b) => (o.uturn ? 0 : (a.back || 0) - (b.back || 0)) || by(a) - by(b)).slice(0, 4), fail, mode: route.mode };
  }
  return { find };
})();
