# BERKIOS GRAPHIC v0.7.135 — entrées du canevas MyGame

Cette version prépare le runtime BERKIOS CODE à recevoir les gestes d'un jeu depuis le composant natif « Canevas de jeu », sans embarquer le jeu dans une page HTML séparée.

## Entrées disponibles dans l'aperçu Studio

Lorsqu'un canevas de jeu est touché/cliqué, les variables BERKIOS suivantes sont actualisées :

- `$jeu_debut_x`, `$jeu_debut_y` : position initiale du pointeur ;
- `$jeu_x`, `$jeu_y` : dernière position du pointeur ;
- `$jeu_fin_x`, `$jeu_fin_y` : position au relâchement ;
- `$jeu_glisse` : `1` si le pointeur a été déplacé, sinon `0` ;
- `$jeu_action` : `clic` ou `glisser` ;
- `$jeu_pointeur` : identifiant du pointeur (utile souris/stylet/tactile).

Les positions sont exprimées dans les coordonnées logiques du canevas, indépendamment de son agrandissement CSS. Les événements de composant BERKIOS CODE existants (`quand clic`) sont déclenchés normalement ; le script peut donc lire ces variables et appliquer la logique du jeu.

## Limite explicite

Cette étape fournit le canal d'entrée du canevas dans l'aperçu Studio. Elle ne prétend pas ajouter à elle seule un modèle natif complet de piles de cartes, le mélange/distribution, l'annulation ou le glisser-déposer Klondike multiplateforme dans le runtime Flutter compilé. Ces fonctions doivent être implémentées dans le runtime commun puis couvertes par des tests de parité Studio/Flutter avant de déclarer le Solitaire natif complet.
