# BERKIOS GRAPHIC v0.7.183 — Permissions des médias natifs

## Changements
- Android : le Bridge ajoute `CAMERA` et `RECORD_AUDIO` au manifeste généré et déclare `android.hardware.camera` comme facultative.
- iOS : ajoute `NSCameraUsageDescription` et `NSMicrophoneUsageDescription` au `Info.plist` quand les clés sont absentes. Les descriptions existantes sont conservées.
- Version Bridge alignée sur `0.7.183`.

## Vérification et limites
- Les tests Node et contrôles syntaxiques vérifient la non-régression du dépôt.
- La génération Flutter native, `flutter pub get`, `flutter analyze`, la compilation Android/iOS et les permissions sur appareil doivent encore être exécutées sur une machine avec les SDK nécessaires.
- Les permissions déclarées ne remplacent pas le contrôle des autorisations au moment de l’exécution ni le refus de commande via la politique de permissions BERKIOS.
