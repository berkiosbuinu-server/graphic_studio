# BERKIOS GRAPHIC v0.7.60 — Code des composants dans le Studio

- Ajout d'un interpréteur contrôlé de commandes dans `widget.script` pour l'aperçu du Studio.
- Commandes : `message`, `set`, `increment`, `decrement`, `show`, `hide`, `toggle`, `open`, `calculate`.
- Le clic d'un composant exécute son script en complément de son action native existante.
- Le contrôle de l'éditeur valide les commandes reconnues quand un composant est sélectionné.
- Ajout de dix exemples `.berkios.json` dans `examples/code-composants/`.

Sécurité : le moteur ne fait pas d'`eval` et n'exécute pas de JavaScript libre. Les scripts sont enregistrés dans le projet. Cette étape concerne le runtime d'aperçu du Studio ; le runtime Flutter généré doit encore être raccordé au même contrat.
