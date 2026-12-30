# v0.7.168 — Registre unique des fonctions Excel, actions métier du runtime

## Problème corrigé
Trois listes de fonctions vivaient en parallèle (traducteur, moteur de calcul d'`excel_engine`, et une copie du moteur dans `studio/src/main.ts` limitée à 7 fonctions). Une fonction pouvait donc être « reconnue » sans être exécutable.

## Nouveautés
- **`excel_engine/src/function-registry.mjs`** : source unique (nom Excel, nom BERKIOS, catégorie, arité, implémentation) de **96 fonctions**. Traducteur, moteur et Studio la lisent ; `FONCTIONS_EXCEL.md` en est généré et testé.
- Priorités 1 et 2 complètes, plus : `AVERAGEIF(S)`, `MAXIFS`, `MINIFS`, `HLOOKUP`, `IFS`, `SWITCH`, `CHOOSE`, `TEXT`, `TEXTJOIN`, `CONCAT`, `SUBSTITUTE`, `REPLACE`, `FIND`, `SEARCH`, `PROPER`, `EDATE`, `EOMONTH`, `WEEKDAY`, `DAYS`, `SUMPRODUCT`, `MEDIAN`, `LARGE`, `SMALL`, `ROUNDUP/DOWN`, `CEILING`, `FLOOR`, etc.
- Moteur : noms définis, constantes matricielles, opérations matricielles (`SUMPRODUCT((A1:A9="x")*B1:B9)`), fonctions scalaires appliquées à une plage, `SUMIF` redimensionné, `SUBTOTAL` (lignes filtrées / masquées).
- `translateFormula` retourne `executable` et `functions`, ne modifie plus le contenu des chaînes de texte (`"a=b;c&d"`), signale les fonctions connues mais non exécutables (`FILTER`, `OFFSET`, `INDIRECT`, `LET`…) avec `reason: known-not-executable`.
- Import : `excelTranslation.formulaSupport` (formules calculées / à revoir / fonctions non exécutables) ; noms définis transmis au moteur.
- **Studio** : `recalculateImportedSheet` et la traduction des formules utilisent le moteur partagé (cross-feuilles, noms définis). `studio/vite.config.ts` autorise la lecture d'`excel_engine`.
- **Actions métier (priorité 3)** : actions `ui-message` et `run-procedure` ; extraction VBA de `MsgBox "littéral"` et des appels de procédures du même module (`project.procedures`, `enableExcelProcedure`) ; `validateAction` (adresses valides, valeurs littérales) ; erreur isolée par action ; appels bornés (profondeur 8, 1000 actions). Le VBA n'est jamais exécuté.

## Compatibilité avec la v0.7.168 initiale
Les 82 tests existants passent sans modification. Contrats conservés : `evaluateFormula(formule, feuille, classeur)` renvoie la valeur, `supportedRuntimeFunctions`, diagnostics `{code, cell, message, sheet}` (détails dans `calculationDiagnostic` de la cellule), valeur Excel importée utilisée par les dépendants d'une cellule non exécutable.

## Vérification
- `excel_engine` : 282 tests (200+ comparaisons de formules à des résultats Excel attendus, cohérence registre/traducteur/moteur, circularité, chaînes de 20 000 cellules dans les deux sens, actions métier).
- `studio` : 864/867 ; les 3 échecs (`module-contracts`, contrat de module) et les erreurs `tsc` de `module-contracts.ts` / `project-folder.ts` existent déjà dans la v0.7.167 fournie (`ModuleContract` absent de `model/project.ts`) et ne sont pas liés à cette version.
- Les résultats attendus ont été écrits à la main d'après la sémantique d'Excel : **pas de comparaison automatisée avec Microsoft Excel**.

## Limites
Pas de déversement matriciel, pas de classeurs liés, dates 1900 uniquement, noms de mois/jours de `TEXT` non pris en charge, traduction VBA volontairement partielle (diagnostics pour le reste).
