# BERKIOS GRAPHIC v0.7.135 — moteur Solitaire natif MyGame

## Moteur Flutter / BERKIOS CODE

Ajout d’un modèle Klondike persistant dans le runtime commun `bridge/runtime/berkios_script.dart`, avec commandes BERKIOS natives :

- `jeu-solitaire-nouvelle "Canevas" [1|3]` : mélange les 52 cartes, distribue les 7 colonnes et prépare pioche/fondations.
- `jeu-solitaire-piocher "Canevas"` : pioche une ou trois cartes, ou recycle la défausse.
- `jeu-solitaire-deplacer "Canevas" source index offset destination index` : vérifie les règles avant de déplacer.
- `jeu-solitaire-toucher "Canevas" x y` : sélectionne et déplace les cartes par interactions tactiles/clic coordonnées.
- `jeu-solitaire-annuler "Canevas"` : annule un coup, historique jusqu’à 100 coups.
- `jeu-solitaire-dessiner "Canevas"` : redessine via les primitives natives du canevas.

Le modèle gère l’alternance rouge/noir, les rangs, les rois sur colonnes vides, les fondations par enseigne, le retournement de carte, score, compteur de coups et victoire. Les cartes et les opérations de dessin sont rendues par `canvasOp` du runtime BERKIOS, pas par une page HTML.

## Application exemple

`examples/solitaire.berkios.json` appelle désormais les commandes natives MyGame dans son script BERKIOS CODE. Il ne dépend pas de `examples/solitaire/index.html`.

## Validation et limites connues

Les fichiers JSON et la bibliothèque MyGame sont validés syntaxiquement. L’environnement de travail ne dispose pas de Dart/Flutter pour compiler le runtime ; la compilation Flutter et les tests tactiles multiplateformes doivent être exécutés sur une machine avec le SDK configuré. L’événement de clic doit fournir les coordonnées locales du canevas dans `$jeu_x` et `$jeu_y` pour le geste de sélection.
