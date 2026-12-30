# BERKIOS GRAPHIC v0.5.23

## Correctif du build Windows

- Sur Windows, Flutter est généralement fourni sous forme de `flutter.bat`. Le Bridge l’exécute maintenant via `cmd.exe`, car `spawn("flutter", ..., shell:false)` ne lance pas de manière fiable les scripts `.bat`.
- Les erreurs HTTP 502 affichent maintenant le journal de compilation Flutter et le dossier du projet généré dans le Studio.
- Le Bridge distingue le succès de la génération du code et l’échec de la compilation, afin de faciliter le diagnostic.

La compilation doit encore être validée sur la machine Windows de l’utilisateur : les tests automatisés ne remplacent pas un vrai `flutter build windows --release`.
