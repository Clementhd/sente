// Démarrage : lit les tracés enregistrés, lance l'app, installe le mode hors connexion
(async () => {
  const kept = await Net.init();
  try { startApp(kept); document.getElementById('gate').remove(); }
  catch (e) { console.error(e); document.getElementById('gt').textContent = 'L’outil n’a pas pu démarrer. Recharge la page.'; }
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  // L'outil s'ouvre depuis sa copie. Quand une nouvelle version est téléchargée, on propose de la charger.
  const sw = navigator.serviceWorker;
  const offer = r => { if (r && r.waiting && sw.controller) window.newVersion(() => { sw.addEventListener('controllerchange', () => location.reload(), { once: true }); r.waiting.postMessage('charger'); }); };
  const go = () => sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    if (!r) return;
    offer(r); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') offer(r); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }, () => {});
  window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 2000);
})();
