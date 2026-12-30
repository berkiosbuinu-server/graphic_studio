# v0.7.192 — Copier/coller les styles de composants

## Nouveautés
- Ajout de commandes « Copier le style » et « Coller le style » dans l’inspecteur de propriétés.
- Le presse-papiers de style conserve une copie indépendante du style visuel et des effets de survol du composant source.
- Le style peut être appliqué à un autre composant sans remplacer son contenu, son identifiant, sa position, ses actions ni ses liaisons de données.
- Si le composant source ne possède pas d’effet de survol, le collage retire l’effet de survol précédent du composant cible pour que le résultat corresponde à la source.
- Les commandes sont disponibles dans l’éditeur et les changements sont enregistrés via le mécanisme normal du projet.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 909 tests réussis, aucun échec.
- Le build Vite complet n’a pas été exécuté dans cet environnement, où `vite` n’est pas installé localement.
