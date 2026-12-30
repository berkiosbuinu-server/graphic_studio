# BERKIOS GRAPHIC — Phase A4 : harmonisation du thème Flutter

## Ajouts
- Renforcement du thème global Flutter à partir des jetons `designTheme` du projet.
- Harmonisation des styles des boutons principaux, secondaires et textuels : couleurs, espacements et arrondis.
- Harmonisation des champs de formulaire : fond, bordure, état focalisé et erreurs.
- Harmonisation de la barre d’application, des séparateurs, des infobulles et des notifications Snackbar.
- Conservation des thèmes clair/sombre et du mode automatique introduits en phase A3.
- Ajout d’assertions au test de propagation du thème pour vérifier la génération de ces styles.

## Vérifications
- `node --check bridge/generator.mjs` : réussi.
- `node --check bridge/tests/generator.test.mjs` : réussi.
- Tests Bridge : 211 réussis.
- Tests Studio : 903 réussis.
- `npm run typecheck` dans `studio` : réussi.
- La compilation Flutter réelle n’a pas été exécutée : la commande `flutter` n’est pas disponible dans l’environnement. Les tests vérifient la génération et la structure du Dart, pas une compilation native complète.

## Limites connues
- Les widgets qui définissent leurs propres couleurs ou styles explicitement peuvent continuer à remplacer les styles globaux ; ils nécessitent une configuration spécifique au composant.
- Les couleurs `success` et `warning` restent des jetons disponibles, mais ne sont pas appliquées automatiquement à tous les composants métier, car leur rôle dépend du composant et de son état.
