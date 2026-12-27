# 🌡️ Home Temperature Analyzer

![PowerShell](https://img.shields.io/badge/PowerShell-5391FE?style=for-the-badge&logo=powershell&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)

Un outil local (aucun serveur externe) pour croiser tes données
**Netatmo** (température intérieure, consigne, cycles de chauffage) avec la **météo extérieure
officielle** (Météo-France), et visualiser tout ça avec navigation par période, comparaisons,
détection d'anomalies et vitesse de réchauffement/refroidissement.

Tout tourne en local sur ta machine : un script PowerShell sert une page web, interroge les APIs
Netatmo et Météo-France à ta demande, et garde tout en cache localement (rien n'est envoyé à un
serveur tiers, à part les appels aux APIs officielles, et la copie dans ton Dropbox si tu l'utilises).

## Fonctionnalités

- Récupération automatique via les APIs officielles Netatmo et Météo-France (DPClim + DPObs)
- Cache local incrémental — pas de retéléchargement à chaque ouverture
- Navigation Jour / Semaine / Mois / Année, avec comparaison à la période précédente, au même stade
- Températures intérieure, extérieure et consigne ; heures de chauffe et pluie, chacune dans son graphique
- Comparaison à météo semblable : heures de chauffe selon le froid, chaleur intérieure selon la chaleur dehors
- Vitesse à laquelle le logement se réchauffe le jour et refroidit la nuit, hors chauffe (°C/h)
- Journée type, et moyennes jour / nuit selon le vrai lever/coucher du soleil du lieu
- Anomalies : épisodes inhabituels pour la météo et l'heure, que ni le chauffage ni la consigne n'expliquent

## Prérequis

- Windows avec PowerShell (inclus par défaut)
- Un compte Netatmo avec un module thermostat (ou station intérieure)
- Un compte gratuit sur [portail-api.meteofrance.fr](https://portail-api.meteofrance.fr)

## Installation

1. Clone ou télécharge ce repo.
2. Double-clique sur **`lancer.bat`**. `config.json` est créé dès le premier enregistrement.
3. Si Windows affiche un avertissement SmartScreen ("Windows a protégé votre ordinateur"), clique
   "Informations complémentaires" puis "Exécuter quand même" — normal pour un script téléchargé.
4. Ton navigateur s'ouvre sur `http://localhost:8080`.

## Configuration

### Logement

Renseigne le nom, la latitude et la longitude dans le dashboard : elles servent au calcul du lever et
du coucher du soleil, et restent dans `config.json`, sur ta machine. `history_start`, à modifier
directement dans `config.json`, fixe le début de l'historique à récupérer.

### Météo-France

1. Crée un compte sur [portail-api.meteofrance.fr](https://portail-api.meteofrance.fr).
2. Abonne-toi aux APIs **"Données Publiques d'Observation"** (DPObs) et **"Données Publiques de
   Climatologie"** (DPClim) — gratuites.
3. Sur la page d'une des deux APIs, clique **"Générer Token"**. Dans la commande curl affichée,
   repère la valeur après `Authorization: Basic` — c'est ton **Application ID**, une longue
   chaîne encodée. C'est ça qu'il faut coller dans le champ "Application ID Météo-France" du
   dashboard (pas le token affiché juste après, qui expire au bout d'1h — l'Application ID, lui,
   ne périme pas et sert à regénérer un token à la demande).

**Trouver le code de ta station** : télécharge la liste des stations via
```
https://public-api.meteofrance.fr/public/DPObs/v2/liste-stations?format=csv
```
(nécessite d'être authentifié — passe par le dashboard une fois connecté, ou utilise un outil
comme `curl`/Postman avec ton token). Cherche la station la plus proche de chez toi par
coordonnées GPS (colonnes `Latitude`/`Longitude`), et privilégie une station en catégorie
**RADOME** (réseau automatique) plutôt que **ETENDU** si tu as le choix — plus fiable pour les
relevés fins. Le code à renseigner est la colonne `Id_station` (8 chiffres).

### Netatmo

1. Crée une app sur [dev.netatmo.com](https://dev.netatmo.com) (My Apps → Create).
2. Renseigne comme **redirect URI** : `http://localhost:8080/auth/netatmo/callback`
3. Note le `client_id` et le `client_secret` de l'app créée.
4. Dans le dashboard, colle ces deux valeurs et clique "Enregistrer + connecter Netatmo" — tu
   seras redirigé vers Netatmo pour autoriser l'accès, puis renvoyé automatiquement ici.

## Utilisation au quotidien

Double-clique `lancer.bat`, clique **Rafraîchir** pour aller chercher les nouvelles données
(seuls les points manquants depuis la dernière fois sont redemandés), navigue par période avec
les onglets Jour/Semaine/Mois/Année.

### Collecte automatique

Pour ne plus avoir à cliquer, installe la tâche Windows, une seule fois et sans droits d'administrateur :

```
powershell -NoProfile -ExecutionPolicy Bypass -File tache.ps1
```

Elle collecte et sauvegarde les mesures toutes les heures, sans fenêtre, que le programme soit ouvert ou
non. Si le PC est éteint, elle rattrape le retard à son retour. Le résultat s'affiche en haut du dashboard
et le détail est dans `cache\collecte.log`. Ajoute `-Remove` à la commande pour la retirer, et relance-la si
tu déplaces le dossier du programme.

## Sauvegarde

Si Dropbox est installé, les mesures sont copiées dans `Dropbox\Temperature` au démarrage et après
chaque collecte. Sur un nouveau PC, elles reviennent toutes seules au premier lancement. Un
autre dossier peut être choisi dans la configuration. Les clés ne sont jamais copiées.

Le format et la restauration sont décrits dans [docs/SAUVEGARDE.md](docs/SAUVEGARDE.md).

## Appli Android

L'appli du dossier [android](android/README.md) lit cette sauvegarde pour suivre les mesures depuis un téléphone.

## Structure du projet

```
lancer.bat               ← à utiliser pour démarrer
start.ps1                ← démarre le serveur local
collecte.ps1             ← collecte et sauvegarde sans fenêtre
tache.ps1                ← installe ou retire la collecte toutes les heures
server/Load.ps1          ← charge ce qui est commun au serveur et à la collecte
server/Files.ps1         ← lecture et écriture sûre des fichiers
server/Log.ps1           ← messages du terminal et journal
server/Lock.ps1          ← un seul processus touche aux données à la fois
server/Status.ps1        ← dernier résultat de la collecte et de la sauvegarde
server/Config.ps1        ← configuration locale
server/Store.ps1         ← stockage et fusion des mesures
server/Backup.ps1        ← synchronisation avec Dropbox
server/MeteoFrance.ps1   ← collecte Météo-France (DPClim + DPObs)
server/Netatmo.ps1       ← connexion et collecte Netatmo
server/Http.ps1          ← routes et réponses HTTP
web/                     ← le dashboard : calculs, périodes, échelles, graphiques, panneaux
tests/                   ← tests des calculs, du stockage et de la sauvegarde
android/                 ← l'appli Android
docs/SAUVEGARDE.md       ← format de la sauvegarde
config.example.json      ← clés de configuration et valeurs par défaut
config.json              ← tes clés et ton logement (jamais suivi par Git)
cache/                   ← tes mesures (jamais suivies par Git)
```

## Tests

```
node --test "tests/*.test.js"
powershell -NoProfile -ExecutionPolicy Bypass -File tests\serveur.tests.ps1
```
## Sécurité et vie privée

`config.json` et `cache/` sont exclus par `.gitignore` — ils ne partent jamais sur Git, c'est
volontaire : le premier contient tes clés API et tokens, le second tes données personnelles.

⚠️ Si tu commites `config.json` par erreur avant de le retirer de Git, changer le `.gitignore`
après coup ne l'efface pas de l'historique. Il faudrait alors régénérer tes clés API (Netatmo et
Météo-France) par sécurité, en plus de nettoyer l'historique Git.

## Limitations connues

- L'historique Météo-France (DPClim) arrive avec une à deux heures de retard. Le dashboard comble ce
  délai avec le temps réel (DPObs), puis remplace ces points provisoires par les valeurs définitives.
- Pensé pour un seul logement et un seul thermostat.

La suite est dans [ROADMAP.md](ROADMAP.md).
