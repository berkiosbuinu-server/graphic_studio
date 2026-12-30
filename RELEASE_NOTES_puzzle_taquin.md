# BERKIOS GRAPHIC — Exemple « Taquin » (jeu puzzle)

Ajouté : `examples/application/jeux/` (README, `puzzle-taquin.berkios.json`), `scripts/build-puzzle-taquin-example.mjs`, `studio/tests/example-puzzle-taquin.test.ts` (6 tests), entrées INDEX / README / CHANGELOG.

Constats du langage :
1. `liste-contient "$nb" "$i" "$ok"` compare le texte « $i » : écrire `"{$i}"` (les arguments d'indice numériques, eux, acceptent `"$i"`).
2. `repeter` ne peut pas suivre `alors` : l'envelopper dans une fonction.
3. `liste-modifier` réécrit la liste avec « , » : comparer toujours après `liste-joindre "$liste" ","`.

Limites : validé par simulation, pas à l'écran ; Dart non compilé ; 4×4 seulement, sans image ni animation.
