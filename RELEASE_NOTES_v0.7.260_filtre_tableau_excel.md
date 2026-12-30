# BERKIOS GRAPHIC v0.7.260 — Filtre des tableaux Excel importés (FACTURE AUTOMATISEE, feuille VENTE)

## Problème
Sur la feuille VENTE, le bouton TELEPHONE (`filtretelephone` : `AutoFilter 3, Range("G6")`) et EFFACER LE FILTRE ne changeaient rien à l'écran.
La traduction VBA était correcte (`table-filtre-effacer`, `cellule-lire "G6"`, `table-filtrer "VENTE" 3 …`) ; deux défauts à l'exécution :

1. **L'affichage ignorait le filtre.** `table.filter` enregistrait l'état du filtre dans l'hôte classeur, mais le composant tableau (lié à un modèle de données) ne le lisait jamais.
2. **La « feuille active » restait figée.** `Range("G6")` sans feuille doit lire la feuille affichée (ActiveSheet). L'hôte la fixait à la création, puis seule la commande `feuille-activer` la changeait : en arrivant sur VENTE par la navigation, G6 était lu sur une autre feuille (vide).

## Correctifs
- `excel_engine/src/excel-script-host.mjs` : nouvelle fonction exportée `matchesFilterValue` (égalité sans casse ni espaces, nombre contre texte, jokers `*` et `?`, critère vide = aucune ligne masquée) ; `visibleRows` l'utilise ; nouvelle méthode `filterOfRange(feuille, plage)`.
- `studio/src/main.ts` : le composant tableau applique le filtre actif du tableau Excel qu'il représente (`excelRange`) ; message « Aucune ligne ne correspond au filtre. » ; la feuille active du classeur est alignée sur l'interface affichée avant chaque commande « Classeur ».

## Validation
- `excel_engine/tests/table-filter-display.test.mjs` : 4 tests réussis ; tests existants (vba-component-code, sheet-print, components-runtime) : 15/15.
- Syntaxe de `studio/src/main.ts` vérifiée après patch ; `tsc --noEmit` et le test dans le Studio à lancer sur votre machine (`npm run typecheck`).
- Non traité : l'application Flutter exportée (bridge/runtime) n'a pas été modifiée.
