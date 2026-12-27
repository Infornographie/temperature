# Roadmap

## Étapes

1. ~~Fiabiliser les calculs et découper le code~~
2. ~~Sauvegarde Dropbox~~ ([format](docs/SAUVEGARDE.md))
3. **Collecte sans clic** : tâche planifiée Windows à l'ouverture de session puis toutes les heures. Relire
   les jetons Netatmo avant chaque appel, car la tâche et le programme ouvert les renouvellent tous deux.
4. **Visualisations utiles**
   - Hiver : consigne affichée à côté de la température, heures de chauffe par jour, degrés-jours,
     heures de chauffe selon la température extérieure.
   - Été : journal d'événements (protections posées, fenêtres ouvertes), comparaison avant / après à
     météo semblable, heures d'inconfort, signal « ouvre / ferme les fenêtres ».
   - Pluie dans son propre graphique, à échelle normale.
   - Comparaison de deux périodes coupées à la même durée, et mention des années partielles.
   - Configuration repliée une fois connecté, messages à côté du bouton Rafraîchir.
5. ~~Appli Android native, qui lit la sauvegarde Dropbox~~ ([mode d'emploi](android/README.md)). Pistes si le besoin
   se confirme : widget, alertes.

## Dette connue

- **Anomalies** : les saisons partagent la même référence, le chauffage n'est pas pris en compte et les
  relevés d'un même épisode sont comptés un par un. À revoir avec l'étape 4.
- **Vitesses en vue mois et année** : la moyenne d'une journée entière est presque nulle, la courbe n'apprend
  rien. À remplacer par la vitesse de chauffe le jour et de refroidissement la nuit, avec l'étape 4.
- **Chart.js vient d'un CDN** : sans Internet, pas de graphiques. À embarquer dans le dépôt.
- **Clés en clair** dans `config.json` : acceptable en local, à revoir si le programme est distribué.
- **Écriture d'un seul côté** : la sauvegarde suppose un seul PC. Deux PC qui collectent en même temps
  peuvent créer des copies en conflit dans Dropbox, que le programme ignore.
- **Calculs en double** : l'appli Android refait en Kotlin une partie des calculs de `web/js`. À vérifier des deux
  côtés avec un même jeu de mesures et de résultats attendus, dès que l'étape 4 ajoute un calcul commun.
- **APK compilé à la main** et non réduit : à automatiser et à alléger avant de distribuer l'appli.
