# BERKIOS GRAPHIC — Phase A6 : éditeur de styles par composant

## Ajouts
- La section de style de chaque composant propose maintenant des préréglages locaux : Principal, Surface, Contour, Danger et Réinitialiser.
- Les préréglages s'appuient sur les jetons de design du projet (palette claire ou sombre selon le mode sélectionné), la taille de texte de base et le rayon global.
- Après application, les propriétés restent modifiables individuellement dans l'inspecteur : couleur du texte, fond, typographie, alignement, bordure et arrondis.
- Les préréglages sont stockés dans le style du composant ; ils ne modifient pas le thème global et n'écrasent pas les styles des autres composants.
- Le préréglage Réinitialiser restaure le style historique par type et supprime les effets de survol personnalisés.

## Fichiers principaux
- `studio/src/model/component-style.ts` : calcul des préréglages à partir du thème.
- `studio/src/main.ts` : commandes de préréglage dans l'inspecteur.
- `studio/tests/component-style.test.ts` : tests unitaires des préréglages.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 909 tests réussis, aucun échec.
- Le build Vite complet n'a pas été validé dans cette phase.
