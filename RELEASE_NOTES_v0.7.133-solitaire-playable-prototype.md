# v0.7.133 — Solitaire Klondike jouable (prototype navigateur)

## Ajouts
- Ajout de `examples/solitaire/index.html`, prototype autonome du Klondike sans dépendances réseau.
- Distribution aléatoire complète des 52 cartes, règles de déplacement tableau/fondations, pioche 1/3, recyclage, drag-and-drop, sélection alternative, annulation, score, chronomètre et victoire.
- Conservation du projet BERKIOS `examples/solitaire.berkios.json`, des commandes de bibliothèque MyGame et des ressources SVG.

## Limite connue
Le prototype HTML est jouable dans un navigateur mais n’est pas encore intégré au runtime BERKIOS CODE. L’intégration native nécessite un modèle de piles dans le moteur et la transmission des coordonnées/gestes de pointeur au script BERKIOS. Ne pas présenter l’exemple JSON comme un clone natif complet tant que ce travail n’est pas terminé.
