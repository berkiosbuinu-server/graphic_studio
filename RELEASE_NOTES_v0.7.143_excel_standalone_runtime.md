# BERKIOS GRAPHIC v0.7.143 — Runtime Excel autonome

## Ajouts
- Ajout de `excel_engine/src/standalone-runtime.mjs` : chargement d'un projet `.berkios.json`, lecture/écriture de cellules, recalcul local et sauvegarde.
- Les projets importés déclarent `runtime.independentOfExcel = true` et la version du runtime embarqué.
- Les tables structurées sont actualisées après modification de cellule.
- Tests du cycle ouverture → lecture → modification → recalcul → sauvegarde → réouverture.

## Indépendance
- Microsoft Excel n'est pas requis pour exécuter un projet converti.
- La dépendance `xlsx` reste utilisée uniquement par l'importateur, pour lire le classeur d'origine.
- Le runtime ne lance pas de VBA. Les formules non prises en charge doivent rester visibles dans les diagnostics.

## Vérification
- `node --test excel_engine/tests/*.test.mjs` : 6 tests réussis.

## Limites
Le runtime n'est pas encore branché à tous les composants et événements visuels du Studio. La compatibilité Excel complète, les références inter-feuilles complexes, les formules dynamiques, les fonctions financières spécialisées et la traduction générale VBA restent à implémenter et valider.
