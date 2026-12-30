# BERKIOS GRAPHIC v0.7.74 — builds dans le dossier choisi

- Le projet Flutter et les artefacts de build sont créés sous le dossier de sortie choisi dans le Studio (`outputDir`).
- Les cibles restent séparées : Android, Windows et Web.
- Le Bridge corrige son environnement de processus si `PUB_CACHE`, `TEMP`, `TMP` ou `TMPDIR` pointe vers un lecteur Windows absent (ex. `D:\`). Les variables système de Windows ne sont pas modifiées.
- Les tests Bridge couvrent désormais explicitement la cible Web.

Après remplacement, fermer les anciens processus Bridge et relancer le Studio/Bridge depuis cette version.
