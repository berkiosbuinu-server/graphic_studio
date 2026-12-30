# v0.7.142 — Recalcul Excel et représentation tabulaire

## Ajouts
- Nouveau `excel_engine/src/formula-runtime.mjs`, moteur de recalcul prudent sans `eval` ni `Function`.
- Recalcul local d'un sous-ensemble de formules : références de cellules, plages, opérations arithmétiques et comparaisons, `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `IF`, `AND`, `OR`, `NOT`, `ABS`, `ROUND`, `SQRT`, `POWER` et `IFERROR`.
- Chaque formule porte maintenant `calculatedValue` et `calculationStatus` (`calculated` ou `needs_review`).
- Les formules non prises en charge sont signalées dans les diagnostics au lieu d'être évaluées de façon arbitraire.
- Export d'une représentation `excelTables` (colonnes et lignes normalisées) pour permettre au Studio de construire une grille de données sans relire le fichier d'origine.
- Tests de recalcul en chaîne et de diagnostic des fonctions non supportées.

## Limites connues
- Ce n'est pas encore une compatibilité complète Excel 2013–Microsoft 365. Les fonctions volatiles, tableaux dynamiques, références structurées, liens externes, fonctions financières/statistiques avancées, fonctions personnalisées et dépendances circulaires nécessitent encore du travail.
- `excelTables` est une représentation structurée dans le projet JSON ; l'éditeur visuel de grille directement dans le Studio reste une étape d'intégration distincte.
- Le code VBA n'est jamais exécuté à l'import. L'extraction/traduction générale des modules VBA et des UserForms reste à construire.
- La validation de conversion sur des classeurs réels et des résultats de référence Excel est nécessaire avant une utilisation en production.

## Vérification
- `node --check` réussi sur le convertisseur et le moteur de calcul.
- `node --test tests/*.test.mjs` : 5 tests réussis.
