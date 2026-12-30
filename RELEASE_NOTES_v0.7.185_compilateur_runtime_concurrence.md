# BERKIOS v0.7.185 — Liaison CLI compilateur / runtime concurrence

## Changements

- Ajout de `berkios concurrence <programme.berkios>` et de l’alias anglais `berkios concurrency`.
- `berkios lancer <programme.berkios>` et `berkios run <programme.berkios>` détectent le format déclaratif de concurrence et utilisent le runtime Bridge asynchrone.
- Les fichiers `.bk` existants continuent à suivre le chemin du compilateur et du runtime CLI habituel.
- Documentation mise à jour avec la nouvelle commande.

## Limite explicite

Le format `berkios-concurrency-program` reste un format JSON déclaratif distinct du langage d’interface `.bk`. Cette liaison permet l’exécution depuis la CLI du compilateur, mais n’ajoute pas encore de syntaxe asynchrone native dans les fichiers `.bk`.
