# BERKIOS GRAPHIC — Phase A20 : groupes, calques et organisation avancée

## Nouveautés

- Ajout de l’identifiant `stageGroupId` au modèle de widget pour conserver les groupes dans les composants composites.
- Commandes Grouper et Dégrouper pour la sélection multiple.
- Les éléments appartenant au même groupe sont sélectionnés ensemble lors d’un clic sur le canevas et peuvent être déplacés ensemble.
- Nouveau panneau Calques : sélectionner un élément, basculer individuellement sa visibilité et son verrouillage.
- Les éléments masqués ne sont plus affichés dans l’aperçu du canevas, mais restent accessibles depuis le panneau Calques.
- Réorganisation au premier plan ou à l’arrière-plan de tous les éléments sélectionnés, en conservant leur ordre relatif.
- Alignement à gauche, au centre ou à droite, en haut, au centre vertical ou en bas.
- Distribution horizontale et verticale.
- Les opérations d’organisation et de visibilité passent par l’historique Annuler/Rétablir.

## Vérifications

Les tests automatisés du Studio sont exécutés avec `npm test` depuis `studio`. La compilation TypeScript et le build de production nécessitent l’installation des dépendances du projet.
