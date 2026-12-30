# BERKIOS GRAPHIC v0.7.73 — Builds séparés et cible Web

- La création du squelette Flutter est limitée à la plateforme demandée lors d'un build : Android, Windows ou Web.
- Ajout de la cible Flutter Web (`flutter build web`) et de la sortie `build/web/index.html`.
- Ajout de `web` aux plateformes du projet et à la validation du générateur.
- Correction défensive d'un `PUB_CACHE` Windows configuré sur un lecteur racine absent, tel que `D:\\`.
- Les builds Android APK/AAB, Windows EXE et Web restent des actions distinctes.
