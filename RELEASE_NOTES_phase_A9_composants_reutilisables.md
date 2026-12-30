# Phase A9 — Composants réutilisables

## Nouveautés
- Ajout d'une bibliothèque de modèles de composants réutilisables propre à chaque projet.
- Enregistrement d'un composant sélectionné avec ses propriétés, son contenu, son style et ses actions.
- Insertion d'instances depuis la bibliothèque, avec identifiants et positions indépendants.
- Association des instances au modèle d'origine via `reusableComponentId`.
- Mise à jour explicite du modèle depuis une instance liée, avec propagation aux autres instances du projet, y compris les interfaces non actives.
- Renommage et suppression des modèles. La suppression d'un modèle conserve les composants déjà insérés et retire seulement leur liaison.
- Normalisation et validation à l'import ; limite de 100 modèles par projet et rejet des types invalides / noms dupliqués.
- Compatibilité ascendante : `reusableComponents` et `reusableComponentId` sont facultatifs.

## Limites
- Cette première version enregistre un composant à la fois ; les blocs composés de plusieurs widgets sélectionnés ne sont pas encore des modèles composites.
- La propagation est déclenchée explicitement par « Mettre à jour le modèle » afin d'éviter d'écraser silencieusement les différences locales des instances.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 913 tests réussis, 0 échec.
- Le build Vite complet n'a pas été exécuté dans cet environnement ; Vite doit être installé dans les dépendances locales.
