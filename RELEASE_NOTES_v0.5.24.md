# BERKIOS GRAPHIC v0.5.24

## Correctif du build Windows (suite de v0.5.23)

- Erreur corrigée : `'\"flutter build windows --release"\' n'est pas reconnu comme commande`.
- Cause : le Bridge passait lui-même `'"flutter build windows --release"'` à `cmd.exe /c`. Node échappait les guillemets, et `cmd.exe` cherchait un programme nommé `\"flutter`.
- Correction : le Bridge utilise `spawn("flutter build windows --release", [], { shell: true })`, qui construit correctement la ligne `cmd.exe /d /s /c`.
- Si Flutter est réellement absent du PATH, le journal affiche maintenant une aide explicite.

Validé avec un faux `flutter` sous Linux ; à confirmer sur Windows avec un vrai `flutter build windows --release`.
