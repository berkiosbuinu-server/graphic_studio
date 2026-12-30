# BERKIOS GRAPHIC v0.7.189 — utilitaires UI avancés

## Ajouts
- `queryDataGrid`: filtrage global, tri naturel (texte/nombres) et pagination bornée.
- `queryCalendarEvents`: filtre de recherche/mois et tri chronologique stable des dates reconnues.
- `contrastRatio` et `checkContrast`: calcul du contraste WCAG 2.x avec seuils AA/AAA.
- `renderBarChart`: générateur SVG autonome, limites sur les dimensions et le nombre de points, échappement des libellés pour éviter l'injection de balisage.

## Validation
Tests ciblés : `node --experimental-strip-types --test tests/ui-advanced-v0-7-189.test.ts`
Typecheck : `npm run typecheck`

Ces utilitaires sont des fonctions de runtime réutilisables. Leur ajout ne signifie pas que toutes les commandes du langage de scripts sont automatiquement raccordées à l'interface Studio.
