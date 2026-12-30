# BERKIOS GRAPHIC v0.5.20 — lancement intégré du Bridge local

## Changements
- `start.bat` génère un jeton aléatoire pour la session et démarre automatiquement le Bridge local dans une fenêtre séparée.
- Le Studio attend la disponibilité du Bridge avant de lancer Vite, puis transmet le jeton à la page via une URL locale.
- Le Studio retire immédiatement le jeton de l'URL et le conserve en mémoire ; aucune saisie manuelle de jeton n'est demandée.
- La compilation Windows est activée par le lanceur intégré. Elle nécessite toujours Flutter et les outils C++ de Visual Studio installés et accessibles dans le PATH.

## Limites
- Cette intégration est destinée au lancement local Windows via `start.bat`, pas à une page Studio hébergée à distance.
- Les cibles de compilation réellement prises en charge restent Windows uniquement. Android, Linux, macOS et iOS ne sont pas compilés par cette version.
- La génération ou la compilation réelle n'est pas garantie sans environnement Flutter configuré.
