# Jeu puzzle — Taquin (puzzle coulissant 4×4)

`puzzle-taquin.berkios.json` : 15 tuiles numérotées et une case vide. On fait glisser les tuiles voisines de la case vide jusqu'à obtenir l'ordre 1 → 15. Écrit entièrement en BERKIOS CODE (une interface, 26 composants, aucune bibliothèque).

## Fonctions
- **Mélange toujours résoluble** : la partie part de l'état résolu et applique 200 glissements au hasard (jamais d'état impossible, jamais déjà résolu).
- **Clic ou flèches du clavier** : une tuile ne bouge que si elle touche la case vide ; sinon rien ne se passe.
- **Coups et temps** affichés ; la minuterie s'arrête à la victoire.
- **Tuiles vertes** : bien placées.
- **Meilleur score** (le moins de coups) mémorisé entre deux lancements ; bouton pour l'effacer.
- **Nouvelle partie** (nouveau mélange) et **Recommencer** (même mélange).

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Les flèches demandent que l'aperçu ait le focus (cliquer une fois sur l'interface).

## Comment ça marche (pour apprendre)
Le plateau est la liste `$etat` (16 valeurs, 0 = case vide). La table `$table` donne les voisins de chaque case (`"2,5|1,3,6|…"`). `glisser_tuile` cherche la case vide (`liste-position`), lit ses voisins (`partie`), teste si la tuile jouée en fait partie (`liste-contient`), puis échange les deux cases (`liste-modifier`). `dessiner` met à jour les 16 boutons. Les flèches calculent la case voisine et réutilisent `jouer`. Régénération : `node scripts/build-puzzle-taquin-example.mjs`.

## Limites (non masquées)
- Testé par simulation (`studio/tests/example-puzzle-taquin.test.ts`, 6 tests : mélange résoluble, glissements, victoire, meilleur score, flèches, 400 coups au hasard), pas à l'écran : l'aspect (couleurs, tailles) est à valider dans le Studio.
- Application Flutter : les commandes utilisées existent dans l'interpréteur Dart, mais ce code n'a jamais été compilé ici.
- Taquin 4×4 uniquement, sans animation de glissement ; les tuiles sont des numéros (pas de puzzle d'image).
