# BERKIOS GRAPHIC v0.7.48 — événements conditionnels et formulaires

## Nouveautés
- Ajout d'une évaluation de conditions pour les actions d'événement : `equals`, `not-equals`, `contains`, `gt`, `gte`, `lt`, `lte`, `truthy` et `empty`.
- Ajout de l'action d'événement `set-value`, qui met à jour un champ cible et déclenche les événements `input` et `change`.
- Les événements peuvent appeler `submit-form`, `save-form-local` et `restore-form-local`, en plus des actions déjà prises en charge.
- La documentation de l'inspecteur explique désormais le format des conditions.

## Exemple
```json
[
  {
    "event": "click",
    "actions": [
      { "type": "message", "message": "Le stock est bas", "when": { "widgetId": "stock", "operator": "lte", "value": "5" } }
    ]
  }
]
```
`widgetId` doit correspondre à l'identifiant réel du composant ciblé.

## Vérification
Lancer depuis `studio/` : `npm test`, `npm run typecheck`, puis `npm run build`. Le build Vite doit être confirmé dans un environnement où les dépendances npm sont installées.
