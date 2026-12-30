# Composants de dessin (sans changement de version)

Nouvelle catégorie **« Dessin & cartographie »** (18 composants) du catalogue, placée après « Graphiques & visualisation ».
Détails d'usage et limites : `docs/composants-dessin.md`.

## Ajouts
- Type natif `drawing` (scène vectorielle SVG) : `model/drawing.ts`, `drawing-render.ts`, `drawing-presets.ts`.
- Éditeur de dessin (fenêtre modale) : 10 outils, sélection/redimensionnement, annuler/rétablir, image de fond, grilles, repère cartésien, calibrage géographique.
- Aperçu interactif : main levée (couleurs, épaisseurs, gomme), étiquettes déplaçables, « Vérifier ».
- Évaluateur de formules sans `eval`. Exemple `application/education/atelier-dessin-pedagogique`.
- Schéma JSON du projet : type `drawing` et propriété `drawing`.

## Tests
- Studio : **+38** (`drawing.test.ts` 34, `example-dessin.test.ts` 4). Total 1295, dont 10 échecs **déjà présents avant** ce travail (aucun nouveau).
- `catalog.test.ts` : le compte périmé (300) passe à 320 — ce test échouait déjà (302).
- Vérifié dans Chromium : éditeur (création de chaque forme, sélection, redimensionnement, annuler), aperçu (tracé, gomme, glisser-déposer, vérification) et **Studio réel** (ajout, inspecteur, double-clic, import, aperçu).

## Limites
Export Flutter et site non pris en charge (avertissement explicite) ; pas de commande BERKIOS CODE ; `studio/dist` non régénéré (Vite indisponible ici : lancer `npm run build`).
