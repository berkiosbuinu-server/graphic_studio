# BERKIOS GRAPHIC — Phase A14 : redimensionnement du canevas composite

## Ajouts
- Ajout d'une poignée bleue de redimensionnement sur chaque élément dans l'éditeur visuel des composants composites.
- Redimensionnement par pointeur (souris ou tactile), avec limites de sécurité pour la largeur et la hauteur.
- Champs numériques Largeur et Hauteur synchronisés avec l'aperçu, comme les coordonnées X/Y.
- Ordre d'affichage explicite dans l'aperçu afin que les éléments restent sélectionnables de façon cohérente.
- Les dimensions sont sauvegardées dans le modèle et reprises lors de la synchronisation des instances liées.

## Validation
- Un test de régression vérifie la présence de la poignée, du mode redimensionnement et des limites de dimensions.
- La validation complète TypeScript/tests/build doit être exécutée dans un environnement où les dépendances du Studio sont installées.
