# Roadmap

## Étapes

1. ~~Fiabiliser les calculs et découper le code~~
2. ~~Sauvegarde Dropbox~~ ([format](docs/SAUVEGARDE.md))
3. ~~Collecte sans clic, toutes les heures~~
4. ~~Visualisations utiles sur le PC~~. Reste pour l'été, avant les chaleurs : journal d'événements (protections posées,
   fenêtres ouvertes) pour comparer avant / après à météo semblable, et signal « ouvre / ferme les fenêtres ».
5. ~~Appli Android native, qui lit la sauvegarde Dropbox~~ ([mode d'emploi](android/README.md)). Pistes si le besoin
   se confirme : widget, alertes.

## Dette connue

- **Calculs en double** : l'appli Android refait en Kotlin les calculs du PC (`mesures/` et `web/js`). Une règle changée
  d'un côté doit l'être de l'autre. Journée type, vitesses et anomalies n'existent que sur le PC.
- **Météo semblable** : seule la température compte. Le soleil, l'humidité et les absences sont ignorés.
- **Chart.js vient d'un CDN** : sans Internet, pas de graphiques. À embarquer dans le dépôt.
- **Clés en clair** dans `config.json` : acceptable en local, à revoir si le programme est distribué.
- **Écriture d'un seul côté** : la sauvegarde suppose un seul PC. Deux PC qui collectent en même temps
  peuvent créer des copies en conflit dans Dropbox, que le programme ignore.
- **Calculs en double** : l'appli Android refait en Kotlin une partie des calculs de `web/js`. À vérifier des deux
  côtés avec un même jeu de mesures et de résultats attendus, dès que l'étape 4 ajoute un calcul commun.
- **APK compilé à la main** et non réduit : à automatiser et à alléger avant de distribuer l'appli.
