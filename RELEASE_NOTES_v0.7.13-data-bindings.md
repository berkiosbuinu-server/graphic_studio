# BERKIOS GRAPHIC v0.7.13 — Liaison des composants aux modèles

## Modifications
- Ajout dans l’inspecteur d’une section « Liaison aux données » pour les composants compatibles : champs de saisie, cases à cocher, bascules, listes, sélections, radios, curseurs, labels, panneaux et tableaux.
- Sélection du modèle métier, du champ et du sens de liaison (lecture/écriture, lecture seule ou écriture seule).
- Lorsqu’un modèle est sélectionné, le premier champ est pré-sélectionné lorsqu’il existe.
- Le tableau peut être lié à un modèle ; le runtime Flutter existant charge les enregistrements du modèle et expose les actions de modification/suppression.
- Ajout de tests de contrat pour la configuration de liaison dans l’inspecteur.

## Vérification
- `npm test` : 118 tests réussis.
- `npm run typecheck` : réussi après retrait du dossier local incomplet `node_modules/@types/estree` dans l’environnement de préparation.
- `npm run build` : non exécuté jusqu’au bout, car la dépendance locale `vite` est absente. Réinstaller les dépendances avec `npm ci`, puis relancer `npm run build`.

## Limites connues
Cette version rend la liaison configurable depuis l’inspecteur. La couverture des 25 composants de la famille « Entrées et formulaires » reste à vérifier individuellement dans l’aperçu et dans les applications générées ; ne pas considérer ce lot comme une certification de tous les composants.
