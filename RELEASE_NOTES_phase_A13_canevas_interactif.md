# BERKIOS GRAPHIC — Phase A13 : canevas interactif pour composants composites

## Nouveautés
- Ajout d'un aperçu interactif en grille dans l'éditeur de composants composites.
- Déplacement des éléments par glisser-déposer avec souris ou pointeur tactile.
- Mise à jour synchronisée des champs X/Y lors du déplacement.
- Commandes d'alignement à gauche, d'alignement en haut et de distribution horizontale.
- Les coordonnées restent bornées entre 0 et 10 000 et sont enregistrées par le mécanisme existant de la Phase A12.

## Limites
- Le canevas est un aperçu simplifié : il ne remplace pas encore le rendu réel du Studio et ne permet pas de redimensionner les éléments par poignées.
- La distribution horizontale agit sur la position X des éléments et conserve les extrêmes existants.
