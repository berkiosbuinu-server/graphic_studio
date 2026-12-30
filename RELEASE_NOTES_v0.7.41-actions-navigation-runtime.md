# BERKIOS GRAPHIC v0.7.41 — actions et navigation, suite

## Actions réellement exécutées en aperçu
- Le bouton d’exportation reçoit `write-file` avec CSV comme format initial et un nom de fichier cohérent.
- Le bouton d’impression directe reçoit `print-page` et lance la boîte de dialogue d’impression du système.
- Le bouton d’actualisation reçoit `refresh-data` et relance le rafraîchissement des composants liés, avec retour d’état.
- Les nouvelles actions sont proposées dans le panneau Propriétés et ajoutées au modèle de projet.

## Tests
- Tests de régression ajoutés pour les actions par défaut, leur exécution et leur présence dans le modèle.
