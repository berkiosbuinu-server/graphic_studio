# Phase A17 — Guides intelligents, zoom et édition clavier

## Nouveautés

- Zoom du canevas composite : zoom avant, zoom arrière et retour au niveau initial, avec limites de sécurité.
- Guides intelligents pendant le déplacement : repérage visuel et magnétisme lorsque le bord supérieur/gauche de l'élément déplacé approche d'un bord ou du centre d'un autre élément.
- Déplacement clavier des éléments sélectionnés avec les flèches : 1 unité par pression, ou 10 avec `Maj`.
- Redimensionnement groupé : la poignée de redimensionnement applique les variations de largeur et de hauteur à tous les éléments sélectionnés, dans les limites autorisées.
- Les changements de zoom et de déplacement clavier s'intègrent à l'éditeur composite existant.

## Vérification

Les tests de l'éditeur vérifient la présence des commandes de zoom, des guides/magnétisme, du déplacement clavier et du redimensionnement groupé. Le build TypeScript/Vite doit être vérifié dans un environnement avec les dépendances installées.
