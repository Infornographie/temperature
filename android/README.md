# Appli Android

Affiche sur le téléphone les mesures que le programme PC enregistre dans Dropbox : derniers relevés, températures,
consigne, chauffage et pluie par jour, semaine, mois ou année, et comparaison à météo semblable. Elle lit la sauvegarde sans jamais la modifier,
et en garde une copie pour fonctionner sans réseau. Elle demande Android 8 ou plus récent.

## Relier l'appli à Dropbox

L'appli ne voit que son propre dossier Dropbox, pas le reste du compte.

1. Sur [dropbox.com/developers/apps/create](https://www.dropbox.com/developers/apps/create), crée une appli
   **Scoped access**, type **App folder**, avec le nom de ton choix.
2. Dans l'onglet **Permissions**, coche `files.metadata.read` et `files.content.read`, puis **Submit**.
3. Dans l'onglet **Settings**, copie l'**App key**. L'**App secret** ne sert pas.
4. Écris-la dans `android/local.properties` (jamais suivi par Git), compile et installe l'appli :
   ```
   dropbox.appKey=ta_cle
   ```
5. Dans l'appli, touche **Connecter Dropbox**. Dropbox crée alors le dossier `Applications/<nom de l'appli>`.
6. Sur le PC, indique ce dossier comme dossier de sauvegarde dans la configuration. S'il n'apparaît pas sur le PC,
   coche-le dans la synchronisation sélective de Dropbox.

Sans clé, l'appli fonctionne avec un logement d'exemple.

## Compiler

Il faut un JDK 21 et le SDK Android, dont le chemin va dans `local.properties` (`sdk.dir=…`). Android Studio s'en charge.

```
./gradlew :mesures:test :app:testDebugUnitTest     tests, avec des images des écrans dans app/build/captures
./gradlew :app:assembleDebug                       APK de développement
./gradlew :app:assembleRelease                     APK à installer
```

L'APK de `assembleRelease` est signé si `local.properties` contient `signing.store`, `signing.alias` et
`signing.password`. Garde toujours la même signature : Android refuse une mise à jour signée autrement.

## Structure

```
mesures/     lecture de la sauvegarde et calculs, sans rien d'Android
app/         l'appli
  dropbox/   autorisation et téléchargement
  ui/        écrans et graphiques
```
