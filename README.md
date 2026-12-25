# Traceur

Créer des tracés GPX pour la course à pied et le trail, sur iPhone et sur ordinateur : boucles proposées depuis un point de départ, dénivelé, profil, météo, points d'eau.

Aucun compte, aucun serveur : les tracés restent sur l'appareil. Un lien partagé contient le tracé entier.

## Lancer en local

    python3 -m http.server 8000

Puis ouvrir http://localhost:8000. Aucune installation, aucune étape de construction.

## Services utilisés

Itinéraires : [BRouter](https://brouter.de) et OpenStreetMap. Cartes, altitudes et adresses : Géoplateforme de l'IGN. Sentiers : Waymarked Trails. Points utiles : Overpass (private.coffee). Météo : Open-Meteo. Icônes : Lucide.
