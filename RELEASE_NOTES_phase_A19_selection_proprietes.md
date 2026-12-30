# BERKIOS GRAPHIC — Phase A19 : sélection et propriétés avancées

## Nouveautés

- Sélection multiple par rectangle en faisant glisser le pointeur sur une zone vide du canevas composite.
- Maintien de Ctrl/Cmd pendant le glissement pour ajouter les éléments rencontrés à la sélection existante.
- Panneau de propriétés rapides pour modifier X, Y, largeur et hauteur de l’élément actif, avec validation et limites.
- Les propriétés rapides sont désactivées si l’élément actif est verrouillé.
- Guides intelligents étendus aux bords et au centre théorique du canevas, en plus des autres éléments.
- Les fonctions de déplacement groupé existantes continuent à s’appliquer à la sélection multiple.

## Vérifications

- Tests automatisés : lancer `npm test` depuis `studio`.
- Compilation TypeScript et build Vite : à vérifier avec les dépendances installées.
