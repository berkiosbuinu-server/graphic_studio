# BERKIOS — Concurrence native depuis `.bk`

- Ajout du bloc explicite `concurrence native` pour les applications `.bk` de type commande.
- Ajout de la liaison CLI `lancer fichier.bk` vers le runtime de concurrence lorsqu'un bloc natif est présent.
- Prise en charge des instructions `soit nom = commande(args...)` et `afficher expression`.
- Résolution de références entre étapes et propriétés sans `eval` ni exécution arbitraire de code.
- Documentation et tests dédiés dans `compiler/CONCURRENCE_NATIVE.md` et `compiler/tests/concurrency-native.test.mjs`.
