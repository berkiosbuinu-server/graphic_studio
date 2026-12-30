# BERKIOS GRAPHIC v0.7.137 — commande MyGame `jeu-solitaire-toucher`

## Correction

La bibliothèque `libraries-repo/libraries/mygame.bkl` ne déclarait pas `jeu-solitaire-toucher`, alors que l’exemple `examples/solitaire.berkios.json` l’appelait et que le runtime Dart possédait déjà le gestionnaire natif `solitaire-tap`.

La bibliothèque MyGame passe en version 1.3.1 et ajoute :

- `jeu-solitaire-toucher "Canevas" x y` (alias `solitaire-toucher`) ;
- exactement trois arguments : nom du canevas, coordonnée X, coordonnée Y ;
- délégation vers `solitaire-tap`, qui gère la pioche, la sélection et les déplacements, puis redessine le plateau.

## Test de contrat

Ajout d’un test vérifiant que la commande est déclarée dans MyGame, accepte trois arguments et appelle `solitaire-tap`. Le gestionnaire natif n’a pas été réécrit, car il était déjà présent dans le runtime.
