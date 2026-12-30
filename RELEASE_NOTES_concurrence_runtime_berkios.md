# BERKIOS — runtime de concurrence pour les programmes `.berkios`

- Ajout de `bridge/concurrency-program-runtime.mjs`, exécuteur déclaratif des commandes de concurrence.
- Ajout du CLI `bridge/run-concurrency-program.mjs` pour exécuter un fichier `.berkios` JSON.
- Ajout de l'exemple exécutable `examples/concurrence-asynchronisme/04-runtime-natif.berkios` et de sa documentation.
- Ajout de validations de format, limite de 100 étapes, liste blanche des commandes, références typées vers les résultats précédents et rejet des références inconnues/identifiants dupliqués.
- Aucun code arbitraire ou commande shell n'est évalué par ce runtime.

Validation exécutée :

```bash
node --experimental-strip-types --test bridge/tests/concurrency-program-runtime.test.mjs bridge/tests/system-commands-extra.test.mjs
```

Résultat : 33 tests réussis, 0 échec. L'exemple `.berkios` a aussi été exécuté via le CLI.
