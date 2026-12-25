# Consignes pour Claude Code

Sente : outil de création de tracés GPX (course à pied, trail). Site statique, sans framework, sans construction, sans serveur. Interface en français, tutoiement, phrases courtes, pas de tiret long.

## Fichiers
- `index.html` : toute la structure, et les icônes Lucide en `<symbol>`.
- `app.css` : couleurs en `light-dark()`. La partie `@media(max-width:760px)` est la version téléphone.
- `js/core.js` : calculs purs (distance, dénivelé, GPX, demi-tours). `js/loops.js` : recherche de boucles, « Grande boucle » et « Dans le quartier ».
- `js/services.js` : appels aux services. `js/net.js` : requêtes et sauvegarde IndexedDB.
- `js/share.js` : GPX, lien et QR code. `js/sheet.js` : panneau coulissant du téléphone. `js/app.js` : tout le reste.
- `sw.js` : hors connexion. Ajouter à `FILES` tout nouveau fichier, et changer le numéro de `APP` si un fichier est supprimé.

## Règles du produit
- L'accueil est la carte. Poser un départ propose des boucles aussitôt, à 3 km près de la distance demandée.
- Rien n'est enregistré sans clic sur « Enregistrer » ; un tracé en cours reste un brouillon.
- « Dans le quartier » évite les demi-tours, sauf si l'option est activée.
- Style « Frontale » : encre `#1c2320` et jaune fluo `#dcff4a`, sur les boutons, les tracés et le logo seulement. Les autres couleurs vives sont réservées aux pentes et aux surfaces.
- Au doigt, tout doit être accessible sans survol ni raccourci, avec des cibles d'au moins 40 px.

## Services publics : les ménager
Une demande d'itinéraire à la fois, au plus 20 par recherche de boucles, au plus 5 demandes d'altitude par seconde. BRouter répond parfois « watchdog » : c'est une surcharge, `services.js` réessaie.

## Changer le nom de l'outil
Le nom affiché est dans `index.html` (titre, `apple-mobile-web-app-title`, `.brand`, `#gate`), `manifest.webmanifest`, `README.md` et `core.js` (champ `creator` du GPX). Le nom de sauvegarde est dans `app.js`. Ne pas renommer la base IndexedDB `sente` dans `net.js` : les tracés enregistrés seraient perdus.

## Tester
`python3 tests/essai.py` (demande `pip install playwright` et `playwright install chromium`) : parcours complet au format iPhone et ordinateur, avec de faux services. À lancer avant chaque envoi.
