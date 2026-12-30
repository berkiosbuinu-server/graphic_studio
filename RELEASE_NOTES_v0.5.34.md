# BERKIOS GRAPHIC v0.5.34

## Schéma de projet 1.3 — fondation P1

- Nouveau contrat JSON Schema 2020-12 dans `docs/berkios-project.schema.json`.
- `dataModels` déclare les modèles métier, champs typés et mode de persistance (`memory` ou `sqlite`).
- `widgets[].events` accepte plusieurs événements (`click`, `change`, `submit`, `load`, `focus`, `blur`) avec des actions ordonnées.
- `layout` formalise les modes `absolute`, `flex` et `grid`, direction, espacement, alignement, colonnes/lignes et seuils responsives.
- `widgets[].layout` définit croissance, base, alignement et placement en grille.
- Les projets 1.0, 1.1 et 1.2 restent acceptés et normalisés vers le schéma courant 1.3 par le Studio.
- Le Bridge accepte 1.3 et avertit lorsque le runtime Flutter ne sait pas encore exécuter une fonctionnalité déclarée.

## Limites connues

Cette version établit le contrat de données et la compatibilité. Elle ne prétend pas que flex/grille, SQLite ou toutes les actions sont déjà actives dans les applications Flutter générées.
