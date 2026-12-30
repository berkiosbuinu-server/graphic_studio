# BERKIOS GRAPHIC v0.5.39

## Validation des formulaires dans le runtime Flutter

- L’action `submit-form` valide les composants de saisie de l’interface avant de déclarer la soumission réussie.
- Les règles `required`, `minLength`, `maxLength`, `min`, `max` et `pattern` sont appliquées.
- Les champs de type `email` sont contrôlés avec une validation de format courante ; les champs de type `number` doivent contenir un nombre valide et respectent les bornes configurées.
- Un message personnalisé `validation.message` remplace le message de format lorsqu’il est fourni.
- Les erreurs de validation sont affichées dans une notification, jusqu’à quatre à la fois, pour ne pas masquer l’interface.
- Les événements `submit` du bouton sont déclenchés uniquement après validation réussie.

## Vérifications et limites

- Tests du Bridge : 15/15 réussis avec `node --test bridge/tests/generator.test.mjs`.
- Contrôle de syntaxe Node : `node --check bridge/generator.mjs` réussi.
- La compilation Flutter native et les tests d’exécution sur Windows/Android n’ont pas été exécutés dans cet environnement.
