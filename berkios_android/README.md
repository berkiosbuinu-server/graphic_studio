# berkios_android

Fabrique l'APK d'un projet « Python uniquement » sans réécrire l'application en Dart :
un **client générique** précompilé reçoit votre projet. Ni Flutter, ni SDK Android, ni JDK.

    node berkios_android/pack.mjs mon-projet.berkios.json [dossier]

## Contenu
- `prebuilt/client.apk` : le client Android (une activité Java qui affiche une page web locale).
- `web/` : affichage des écrans (`app.js`) et démarrage de Python (`boot.py`).
- `vendor/pyodide/` : Python 3.14 compilé en WebAssembly (Pyodide 314.0.8, licence MPL-2.0, https://pyodide.org).
- `pack.mjs`, `lib/` : emballage, manifeste, alignement et signature APK (schémas v1 et v2).
- `web/layout.js` : sur un téléphone tenu en portrait, réorganise les écrans conçus en largeur
  (colonnes empilées, rangées à la ligne, groupes de touches en grille). En paysage, l'écran est
  affiché tel que dessiné. L'application suit la rotation du téléphone.
- `client/`, `build-client.mjs` : sources du client, à recompiler seulement si on les modifie.

Le moteur `runtime.py` et le module `berkios` sont ceux de l'application de bureau : ils sont lus dans
le Studio à chaque emballage.

## Clé de signature
Créée au premier APK dans `~/.berkios/android/signature.pem` (ou `BERKIOS_ANDROID_KEY`).
**Sauvegardez-la** et ne la partagez pas : Android refuse une mise à jour signée avec une autre clé.
Augmentez la version du projet à chaque mise à jour.

## Limites
- Android 7 ou plus récent, avec « Android System WebView » à jour.
- Bibliothèque Python standard seulement (pas de paquets pip), sans threads ni processus système.
  `spd-say` / `say` / `espeak` sont redirigés vers la voix d'Android.
- Composants non pris en charge : camera, qrscanner, audiorecorder, video, pdfreader.
- APK uniquement (pas d'AAB pour le Play Store).
- Projets en BERKIOS Script : non concernés, ils gardent la compilation Flutter.
