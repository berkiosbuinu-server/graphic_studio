# BERKIOS GRAPHIC — Phase A21 : groupes imbriqués et gestion avancée des calques

## Nouveautés
- Groupes composites imbriqués dans un groupe existant, avec conservation de l’identifiant du groupe parent.
- Renommage des groupes depuis la liste des calques ; le libellé est partagé par les éléments du groupe.
- Commandes de visibilité et de verrouillage d’un groupe entier depuis un calque membre.
- Réorganisation des calques par glisser-déposer, avec remappage de la sélection active.
- Préservation locale des préférences de l’éditeur composite (grille visible, pas de grille et calque actif) lors de la réouverture.
- La visibilité, le verrouillage, l’ordre et les métadonnées des groupes restent enregistrés dans les enfants du composant composite lors de l’enregistrement.

## Validation
- Tests automatisés du Studio exécutés avec `npm test`.
- La compilation TypeScript et le build Vite doivent être exécutés dans un environnement disposant des dépendances installées et de Node.js conforme au minimum indiqué dans `package.json`.
