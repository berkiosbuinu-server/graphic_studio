# BERKIOS GRAPHIC v0.5.21 — correction du lancement du Bridge

## Correctifs
- Le lanceur vérifie si le port 3000 est déjà occupé avant de démarrer une nouvelle instance.
- Si une ancienne instance est présente, le Studio ne se connecte plus silencieusement à ce serveur : un message indique comment corriger le conflit.
- `bridge/start-bridge.bat` délègue désormais au lanceur racine afin que le Studio et le Bridge partagent le même jeton de session.

## Démarrage recommandé
1. Fermer toutes les fenêtres BERKIOS Bridge déjà ouvertes.
2. Lancer `start.bat` à la racine de l'archive.
3. Ne pas lancer `bridge/server.mjs` directement.

La compilation Windows nécessite toujours Flutter et les outils C++ de Visual Studio correctement installés.
