# Roadmap

## Étapes

1. ~~Fiabiliser les calculs et découper le code~~
2. **Sauvegarde Dropbox** : export automatique après chaque collecte, un fichier par mois, import par
   fusion au démarrage. Le programme ne touche que son propre sous-dossier. Le format doit être lisible
   par l'appli Android.
3. **Collecte sans clic** : tâche planifiée Windows à l'ouverture de session puis toutes les heures.
4. **Visualisations utiles**
   - Hiver : consigne affichée à côté de la température, heures de chauffe par jour, degrés-jours,
     heures de chauffe selon la température extérieure.
   - Été : journal d'événements (protections posées, fenêtres ouvertes), comparaison avant / après à
     météo semblable, heures d'inconfort, signal « ouvre / ferme les fenêtres ».
   - Pluie dans son propre graphique, à échelle normale.
   - Comparaison de deux périodes coupées à la même durée, et mention des années partielles.
   - Configuration repliée une fois connecté, messages à côté du bouton Rafraîchir.
5. **Appli Android native** : lecture de la sauvegarde Dropbox, widget, alertes.

## Dette connue

- **Anomalies** : les saisons partagent la même référence, le chauffage n'est pas pris en compte et les
  relevés d'un même épisode sont comptés un par un. À revoir avec l'étape 4.
- **Vitesses en vue mois et année** : la moyenne d'une journée entière est presque nulle, la courbe n'apprend
  rien. À remplacer par la vitesse de chauffe le jour et de refroidissement la nuit, avec l'étape 4.
- **Chart.js vient d'un CDN** : sans Internet, pas de graphiques. À embarquer dans le dépôt.
- **Clés en clair** dans `config.json` : acceptable en local, à revoir si le programme est distribué.
- **Fichiers réécrits en entier** à chaque collecte : sans effet visible aujourd'hui (moins de 1 Mo pour
  six mois). Le découpage par mois de l'étape 2 règle la question.
