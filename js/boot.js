// Démarrage : lit les tracés enregistrés, lance l'app, installe le mode hors connexion
(async () => {
  const kept = await Net.init();
  try { startApp(kept); document.getElementById('gate').remove(); }
  catch (e) { console.error(e); document.getElementById('gt').textContent = 'L’outil n’a pas pu démarrer. Recharge la page.'; }
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
