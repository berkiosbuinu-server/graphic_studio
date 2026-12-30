# BERKIOS GRAPHIC v0.7.75 — Actions & retours prêts

## Composants activés
- **Menu d’actions** : vrai déclencheur accessible, ouverture des options et réutilisation du moteur de menus runtime (cibles de composants, interfaces et liens selon la configuration existante).
- **Bouton icône seul** : bouton compact avec libellé accessible et prise en charge des événements configurés.
- **Notification toast** : aperçu du type de retour (information, réussite ou erreur), bouton « Tester » connecté au système de notifications runtime et aux événements `click`.
- **État vide illustré** : titre, description, icône et appel à l’action configurables ; le bouton d’action déclenche les événements `click`.

## Configuration
- Pour le toast, la première option peut contenir le message affiché ; à défaut, le texte du composant est utilisé.
- Pour l’état vide, la première option est la description et la deuxième le libellé du bouton d’action.
- Les actions métier personnalisées se configurent via les événements du composant.
- Les quatre composants passent de `preview` à `ready` dans le catalogue.

## Validation
- Ajout de tests ciblés pour le statut, le rendu, les interactions et les styles clair/sombre.
- Les tests ciblés passent. La suite globale contient une défaillance préexistante dans `form-components-coverage.test.ts` (assertion `renderAttachmentList(...)` absente), sans rapport avec ces changements.
- `npm run typecheck` reste bloqué par une erreur préexistante dans `src/main.ts:77` : la constante de plateformes ne fournit pas la clé `web` exigée par son type.
