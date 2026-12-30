# BERKIOS GRAPHIC v0.7.50 — Événements multilingues et exemples pratiques

## Ajouts
- Les actions `message` acceptent un dictionnaire `messages` avec les langues `fr`, `en`, `es`, `sw` et `ar`.
- Compatibilité conservée avec l’ancien champ `message`.
- L’inspecteur décrit le format multilingue et les actions `increment-value`, `decrement-value` et `calculate`.
- Ajout de dix exemples importables illustrant les événements, conditions `when`, messages traduits, actions de formulaire, visibilité et calculs.

## Format
```json
[{"event":"click","actions":[{"type":"message","messages":{"fr":"Stock bas !","en":"Low stock!","es":"¡Pocas existencias!","sw":"Bidhaa zimekaribia kuisha!","ar":"المخزون منخفض!"},"when":{"widgetId":"quantite","operator":"lte","value":"5"}}]}]
```

## Vérifications
Exécuter `npm test`, `npm run typecheck` et `npm run build` dans `studio`.
