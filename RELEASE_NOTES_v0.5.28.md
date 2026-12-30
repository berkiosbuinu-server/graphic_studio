# BERKIOS GRAPHIC v0.5.28

## Correctifs installateur Windows

- Corrige la directive Inno Setup `AppId` au format attendu : `AppId={{GUID}}`.
- Après une compilation réussie, le Studio vérifie le résultat Inno Setup avant d’afficher le succès.
- Si le fichier Setup.exe est créé, une notification verte confirme le succès et indique le dossier `build\installer`.
- Si Inno Setup échoue, le Studio affiche une notification rouge avec le journal d’erreur disponible.
