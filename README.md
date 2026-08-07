# 🌡️ Home Temperature Analyzer

![PowerShell](https://img.shields.io/badge/PowerShell-5391FE?style=for-the-badge&logo=powershell&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)

Un outil local (aucun serveur externe, aucun compte tiers requis) pour croiser tes données
**Netatmo** (température intérieure, consigne, cycles de chauffage) avec la **météo extérieure
officielle** (Météo-France), et visualiser tout ça avec navigation par période, comparaisons,
détection d'anomalies et vitesse de réchauffement/refroidissement.

Tout tourne en local sur ta machine : un script PowerShell sert une page web, interroge les APIs
Netatmo et Météo-France à ta demande, et garde tout en cache localement (rien n'est envoyé à un
serveur tiers, à part les appels aux APIs officielles elles-mêmes).

## Fonctionnalités

- Récupération automatique via les APIs officielles Netatmo et Météo-France (DPClim + DPObs)
- Cache local incrémental — pas de retéléchargement à chaque ouverture
- Navigation Jour / Semaine / Mois / Année, avec comparaison à la période précédente
- Écart intérieur/extérieur, tendance (moyenne glissante), détection d'anomalies chaudes/froides
  (par rapport à l'écart habituel observé à une température extérieure donnée, pas un seuil fixe)
- Vitesse de réchauffement/refroidissement (°C/h)
- Profil horaire moyen (cycle jour/nuit), calculé sur le vrai lever/coucher du soleil du lieu
- % de temps chauffage actif, pluie cumulée

## Prérequis

- Windows avec PowerShell (inclus par défaut)
- Un compte Netatmo avec un module thermostat (ou station intérieure)
- Un compte gratuit sur [portail-api.meteofrance.fr](https://portail-api.meteofrance.fr)

## Installation

1. Clone ou télécharge ce repo.
2. Double-clique sur **`lancer.bat`** (pas besoin de toucher à `start.ps1` directement — le
   `.bat` s'occupe de tout, y compris créer `config.json` automatiquement au premier lancement).
3. Si Windows affiche un avertissement SmartScreen ("Windows a protégé votre ordinateur"), clique
   "Informations complémentaires" puis "Exécuter quand même" — normal pour un script téléchargé.
4. Ton navigateur s'ouvre sur `http://localhost:8080`.

## Configuration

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

## Structure du projet

```
lancer.bat            ← à utiliser pour démarrer (gère la config automatiquement)
start.ps1              ← le serveur local (sert le dashboard + proxy API + cache)
dashboard.html          ← l'interface de visualisation
config.example.json     ← modèle de configuration (copié en config.json au premier lancement)
config.json             ← tes clés/tokens (généré automatiquement, jamais suivi par Git)
cache/                  ← tes données mises en cache localement (jamais suivi par Git)
```

## Sécurité et vie privée

`config.json` et `cache/` sont exclus par `.gitignore` — ils ne partent jamais sur Git, c'est
volontaire : le premier contient tes clés API et tokens, le second tes données personnelles.

⚠️ Si tu commites `config.json` par erreur avant de le retirer de Git, changer le `.gitignore`
après coup ne l'efface pas de l'historique. Il faudrait alors régénérer tes clés API (Netatmo et
Météo-France) par sécurité, en plus de nettoyer l'historique Git.

## Limitations connues / pistes d'amélioration

- DPClim (l'historique Météo-France) a un léger délai de consolidation (~1h) ; le dashboard
  comble automatiquement ce délai via DPObs (temps réel) sans jamais écraser une donnée DPClim
  déjà présente.
- Pensé pour un usage mono-utilisateur, mono-logement. Adapter `meteofrance_station_id` et les
  coordonnées GPS (utilisées pour le calcul du lever/coucher du soleil) dans le code si tu changes
  de lieu.
- Détection de croisement intérieur/extérieur (pour savoir quand ouvrir/fermer les fenêtres) :
  pas encore implémentée.
