# BERKIOS GRAPHIC v0.7.188 — UI interactive

## Améliorations
- Kanban : cartes déplaçables par glisser-déposer natif entre colonnes.
- Kanban : navigation clavier avec flèches gauche/droite pour déplacer une carte entre colonnes.
- Kanban : rôles et libellés accessibles pour les colonnes et les cartes.
- Calendrier : tri chronologique des événements lorsque les dates sont reconnues par le navigateur.
- Calendrier : filtre de recherche accessible avec annonce du nombre d'événements.
- Les titres et données continuent d'être insérés comme texte, pas comme HTML.

## Format des données
Kanban : `{ "columns": [{ "title": "À faire", "cards": [{ "title": "Tâche A" }] }, { "title": "Terminé", "cards": [] }] }`

Calendrier : `{ "events": [{ "date": "2026-10-29", "time": "09:30", "title": "Réunion", "description": "..." }] }`

## Validation
Cette version est un patch de code. Exécuter `npm test` et `npm run typecheck` depuis `studio/` dans un environnement disposant de Node.js conforme à la version déclarée et des dépendances installées. Les contrôles complets n'ont pas été exécutés dans la génération de cet artefact.
