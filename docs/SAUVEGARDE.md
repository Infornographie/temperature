# Format de la sauvegarde

Le programme garde ses mesures dans un dossier synchronisé, `Dropbox\Temperature` par défaut. Ce document
décrit ce qu'une autre application, comme [celle pour Android](../android/README.md), y trouve.

```
Temperature/
  logement.json                     nom et position du logement
  mesures/netatmo/2026-12.json      un fichier par mois
  mesures/meteofrance/2026-12.json
  archives/2026-12.zip              copie figée de « mesures », faite une fois par mois
```

Tous les fichiers sont en JSON, UTF-8 sans BOM, sur une seule ligne. Aucune clé ni aucun jeton n'y figure.

## Emplacement

- Le dossier Dropbox est trouvé grâce au fichier `Dropbox\info.json` du client Windows.
- `backup_dir`, dans la configuration, le remplace par un dossier au choix.
- Une appli Dropbox limitée à son propre dossier ne voit que `Applications/<nom de l'appli>`
  (`Apps/<nom de l'appli>` en anglais). Il suffit alors de pointer `backup_dir` vers ce dossier.
- Le dossier choisi doit déjà exister sur le PC : le programme ne le crée pas. S'il est visible en ligne mais
  pas sur le PC, il faut le cocher dans la synchronisation sélective de Dropbox.

## Mesures

```json
{"format":1,"points":{"1796083200":{"t_int":20.1,"sp_temp":20,"boiler_on":265,"boiler_off":334}}}
```

- Chaque clé de `points` est un horodatage Unix en secondes, donc en UTC. Les clés sont triées.
- Le nom du fichier est le mois **UTC** des points. Pour un mois en heure de Paris, lire aussi le fichier
  précédent.
- Une valeur `null` ou absente veut dire « pas de mesure », jamais zéro.
- Un lecteur ignore les champs qu'il ne connaît pas. `format` change si la structure devient incompatible.

### `netatmo` : un point par demi-heure

L'horodatage est le **début** de la demi-heure.

| Champ | Sens |
| --- | --- |
| `t_int` | Température intérieure moyenne, en °C |
| `sp_temp` | Consigne moyenne du thermostat, en °C |
| `boiler_on`, `boiler_off` | Secondes de chauffe et d'arrêt, en moyenne par tranche de 10 minutes |

La somme des deux derniers vaut donc environ 600, et non 1 800. Seule leur proportion compte :
`part = boiler_on / (boiler_on + boiler_off)`, soit `part × 0,5` heure de chauffe par point.

Le point le plus récent peut être incomplet. Il est corrigé à la collecte suivante.

### `meteofrance` : un point par heure

| Champ | Sens |
| --- | --- |
| `t_ext` | Température extérieure à l'heure dite, en °C |
| `rr1` | Pluie tombée pendant l'heure **précédente**, en mm |
| `provisional` | `true` pour un relevé temps réel, remplacé plus tard par la valeur définitive |

La pluie d'une période s'additionne ici, jamais à travers les points Netatmo : ils sont deux fois plus nombreux.

## Logement

```json
{"format":1,"home_name":"Logement","latitude":45.76,"longitude":4.84}
```

## Règles de synchronisation

La synchronisation a lieu au démarrage du programme et après chaque collecte.

- Chaque mois est fusionné, puis écrit des deux côtés. Un point n'est jamais supprimé.
- Une valeur définitive l'emporte sur une valeur provisoire. Entre deux valeurs définitives, celle du PC gagne.
- **Le PC est le seul à écrire.** Une autre application doit lire ces fichiers sans les modifier.
- Un fichier illisible bloque la synchronisation et s'affiche « en échec ». Il suffit de le supprimer dans la
  sauvegarde, ou de le reprendre dans `archives`.

## Restaurer sur un nouveau PC

1. Installer Dropbox et attendre que le dossier `Temperature` soit synchronisé.
2. Lancer le programme : l'historique revient au démarrage.
3. Ressaisir le logement et les clés Météo-France et Netatmo dans la configuration.
