# BERKIOS GRAPHIC v0.5.36 — Persistance SQLite générique

## Nouveautés

- Couche SQLite embarquée dans le runtime Flutter générique.
- Initialisation SQLite FFI pour Windows, Linux et macOS ; SQLite natif pour Android et iOS.
- Actions de données `data-create`, `data-read`, `data-update` et `data-delete`, utilisables dans les événements et les actions de bouton.
- Les lectures peuvent afficher la liste JSON dans un composant cible ; les valeurs textuelles acceptent les substitutions `{{nomDuComposant}}`.
- Dépendances Flutter et documentation mises à jour.

## Validation

Les tests Node du Bridge vérifient la génération du runtime, les dépendances SQLite et la présence des actions CRUD. La compilation Flutter native doit encore être exécutée sur une machine disposant du SDK Flutter et des outils de chaque plateforme.

## Limites connues

- Le générateur spécialisé de gestion de stock garde encore son propre état en mémoire.
- Les liaisons bidirectionnelles automatiques entre modèles et contrôles ne sont pas encore implémentées.
- Les modèles utilisent une table JSON générique plutôt qu'une table SQL typée par modèle.
