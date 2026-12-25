// Sortir un tracé de l'outil : fichier, menu de partage du téléphone, lien, QR code.
const Share = (() => {
  const GPX = 'application/gpx+xml';
  const file = (name, text, type = GPX) => new File([text], name, { type });
  const canFile = () => { try { return navigator.canShare({ files: [file('a.gpx', 'a')] }); } catch { return false; } };
  // Rend « envoye », « annule » ou « erreur »
  async function sheet(data) {
    try { await navigator.share(data); return 'envoye'; } catch (e) { return e && e.name === 'AbortError' ? 'annule' : 'erreur'; }
  }
  function download(name, text, type = GPX) {
    const u = URL.createObjectURL(file(name, text, type)), a = document.createElement('a');
    a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  /* Lien : le tracé entier tient dans l'adresse, après le #. Il n'est donc envoyé à aucun serveur. */
  function packLine(l) {
    let out = '', py = 0, px = 0;
    const put = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { out += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
    for (const [x, y] of l) { const Y = Math.round(y * 1e5), X = Math.round(x * 1e5); put(Y - py); put(X - px); py = Y; px = X; }
    return out;
  }
  function unpackLine(s) {
    const out = []; let i = 0, y = 0, x = 0;
    const take = () => { let v = 0, b, k = 0; do { b = s.charCodeAt(i++) - 63; if (!(b >= 0)) throw new Error('lien'); v |= (b & 31) << k; k += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < s.length) { y += take(); x += take(); out.push([x / 1e5, y / 1e5, null]); }
    return out;
  }
  const b64 = b => { let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  // Allège la ligne : « eps » est l'écart toléré en mètres
  function thin(c, eps) {
    const k = Math.cos(c[0][1] * Math.PI / 180) * 111195, p = c.map(q => ({ x: q[0] * k, y: q[1] * 111195, q }));
    const cut = []; for (let i = 0; i < p.length; i += 400) cut.push(...Core.simplify(p.slice(i, i + 401), eps).slice(0, -1));
    return [...cut, p[p.length - 1]].map(o => o.q);
  }
  // t : {name, line:[[x,y]], marks:[[x,y,nom,type]]} ; max : longueur souhaitée de l'adresse
  async function link(t, max = Infinity) {
    let url = '';
    for (const eps of [2, 5, 10, 20]) {
      const raw = new TextEncoder().encode(JSON.stringify({ n: t.name, l: packLine(thin(t.line, eps)), w: t.marks }));
      let tag = '0', body = raw;
      try { body = await through(raw, new CompressionStream('deflate-raw')); tag = '1'; } catch {}
      url = location.href.split('#')[0] + '#t=' + tag + b64(body);
      if (url.length <= max) return url;
    }
    return max === Infinity ? url : '';
  }
  async function open(hash) {
    const m = /^#t=([01])([\w-]+)$/.exec(hash); if (!m) return null;
    let b = unb64(m[2]); if (m[1] === '1') b = await through(b, new DecompressionStream('deflate-raw'));
    const j = JSON.parse(new TextDecoder().decode(b)), line = unpackLine(String(j.l));
    if (line.length < 2 || line.length > 50000 || line.some(q => Math.abs(q[0]) > 180 || Math.abs(q[1]) > 85)) throw new Error('lien');
    const marks = (Array.isArray(j.w) ? j.w : []).slice(0, 200).filter(w => isFinite(w[0]) && isFinite(w[1])).map(w => [+w[0], +w[1], String(w[2] || '').slice(0, 60), String(w[3] || '')]);
    return { name: String(j.n || '').slice(0, 80), line, marks };
  }

  function qr(url) {
    const q = qrcode(0, 'L'); q.addData(url); q.make();
    const n = q.getModuleCount(), N = 'http://www.w3.org/2000/svg', v = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path');
    let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    p.setAttribute('d', d); v.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`); v.setAttribute('role', 'img'); v.setAttribute('aria-label', 'QR code du tracé'); v.setAttribute('shape-rendering', 'crispEdges'); v.append(p);
    return v;
  }
  return { canFile, file, sheet, download, link, open, qr };
})();
