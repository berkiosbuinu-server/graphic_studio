# BERKIOS GRAPHIC v0.5.56 — Actualisation des graphiques et KPI

## Nouveautés
- Les graphiques et KPI reliés aux modèles SQLite affichent une commande « Actualiser les données » pour relire les enregistrements après des changements.
- Les erreurs de lecture sont présentées dans un état dédié avec une action « Réessayer », au lieu de laisser le composant dans un état vide indéterminé.
- Un KPI connecté à un modèle existant sans valeurs numériques affiche 0 pour les agrégations numériques, au lieu de réutiliser silencieusement sa valeur de démonstration. L’agrégation `count` continue de compter les enregistrements.

## Tests exécutés
- Bridge : 24 tests réussis avec Node.js 22.16.0.
- `node --check bridge/generator.mjs` : réussi.
- Tests Studio et compilateur : à exécuter avec la version de Node.js prise en charge (>=22.18).
- Analyse Dart et builds natifs Windows/Android : non exécutés dans cet environnement.

## Limites connues
- L’actualisation est manuelle via le bouton ; l’actualisation automatique après chaque mutation de données n’est pas encore garantie pour les graphiques/KPI.
- Les sources restent locales SQLite ; les API REST ne sont pas encore connectées directement aux graphiques/KPI.
- Le code Dart généré doit être validé avec `flutter analyze` et un build natif.
