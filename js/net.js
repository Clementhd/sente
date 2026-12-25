// Accès au réseau et sauvegarde, version navigateur.
// Les tracés et réglages vivent dans IndexedDB, sur l'appareil. Rien n'est envoyé à un serveur à nous.
const Net = (() => {
  /* Requêtes : JSON en GET, ou en POST quand « post » est fourni (Overpass) */
  async function json(url, ms = 30000, post = '') {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
    try {
      const r = await fetch(url, { signal: stop.signal, ...(post ? { method: 'POST', body: new URLSearchParams({ data: post }) } : {}) });
      const text = await r.text();
      if (!r.ok) { const e = new Error(text.slice(0, 200)); e.http = r.status; throw e; }
      return JSON.parse(text);
    } finally { clearTimeout(t); }
  }

  /* Sauvegarde : tout est en mémoire, chaque clé est recopiée dans IndexedDB peu après un changement */
  const mem = new Map(), wait = new Map();
  let db = null, onSaveError = () => {};
  const asked = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  function write(keys) {
    if (!db || !keys.length) return;
    try {
      const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      for (const k of keys) mem.has(k) ? s.put(mem.get(k), k) : s.delete(k);
      t.onerror = t.onabort = () => onSaveError(t.error);
    } catch (e) { onSaveError(e); }
  }
  const later = k => { clearTimeout(wait.get(k)); wait.set(k, setTimeout(() => { wait.delete(k); write([k]); }, 250)); };
  const store = {
    get: (k, d) => mem.has(k) ? JSON.parse(mem.get(k)) : d,
    set(k, v) { mem.set(k, JSON.stringify(v)); later(k); },
    del(k) { if (mem.delete(k)) later(k); },
    keys: () => [...mem.keys()],
    // Écrit tout de suite ce qui attend : appelé quand la page passe en arrière-plan
    sync() { const l = [...wait.keys()]; wait.forEach(clearTimeout); wait.clear(); write(l); },
  };
  async function init() {
    try {
      const r = indexedDB.open('traceur', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      db = await asked(r);
      const s = db.transaction('kv').objectStore('kv'), [keys, values] = await Promise.all([asked(s.getAllKeys()), asked(s.getAll())]);
      keys.forEach((k, i) => { try { JSON.parse(values[i]); mem.set(k, values[i]); } catch {} });
    } catch { return false; } // navigation privée ou stockage bloqué : l'outil marche, sans mémoire
    return true;
  }
  // Demande au navigateur de ne pas effacer les tracés de lui-même
  const persist = () => { try { navigator.storage.persist().catch(() => {}); } catch {} };
  return { json, store, init, persist, set onSaveError(f) { onSaveError = f; } };
})();
