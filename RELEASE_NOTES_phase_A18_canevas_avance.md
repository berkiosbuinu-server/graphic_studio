# BERKIOS GRAPHIC — Phase A18 : canevas avancé

## Nouveautés

- Zoom à la molette dans la zone de travail, avec ancrage approximatif sur la position du pointeur.
- Déplacement de la vue par maintien de la barre Espace puis glissement, ou par bouton central de la souris.
- Grille de l’éditeur composite configurable (8, 16, 24 ou 32 px) et option pour la masquer.
- Verrouillage/déverrouillage de la sélection pour éviter les déplacements et redimensionnements accidentels.
- Indication visuelle des éléments verrouillés et désactivation des actions de verrouillage inutiles.
- Les raccourcis de déplacement au clavier ignorent les éléments verrouillés.

## Vérifications

- Les tests automatisés sont exécutés avec `npm test` dans `studio`.
- La compilation TypeScript et le build Vite doivent être validés dans un environnement avec les dépendances installées.
