# v0.7.168 — Excel Engine : formules essentielles (Priorité 1)

## Contexte
Avant cette version, le traducteur connaissait les noms de `SUMIF`, `VLOOKUP`, `XLOOKUP`, etc., mais le **moteur de recalcul** (`excel_engine/src/formula-runtime.mjs`) ne savait exécuter que 15 fonctions de base. Un classeur importé qui utilisait une fonction de la Priorité 1 ne se recalculait donc pas après modification d'une cellule.

## Ajouts
`SUMIF`, `SUMIFS`, `COUNTIF`, `COUNTIFS`, `VLOOKUP`, `XLOOKUP`, `INDEX`, `MATCH`, `CONCATENATE`, `LEFT`, `RIGHT`, `MID`, `LEN`, `MOD`, `INT`, `SUBTOTAL`.

## Nouveau moteur
`formula-runtime.mjs` est réécrit (tokenizer → parser → AST → évaluateur ; toujours sans `eval`) avec les mêmes exports (`recalculateSheet`, `recalculateWorkbook`) plus `evaluateFormula` et `supportedRuntimeFunctions`. L'ancien évaluateur par expressions régulières interprétait mal `=SUM(A1)+SUM(B1)` et ne gérait ni erreurs Excel, ni références inter-feuilles.

## Changements de comportement (alignés sur Excel)
- `1/0` → `#DIV/0!` (avant : `Infinity`). `AVERAGE` sans nombre → `#DIV/0!`.
- `ROUND(2,5;0)` → 3 et `ROUND(-2,5;0)` → -3 (arrondi loin de zéro).
- `COUNTA` ignore les cellules vides ; `SUM`/`AVERAGE`/`MIN`/`MAX` ignorent texte et booléens d'une plage.
- Cellule en erreur : `calculatedValue` = `"#N/A"` (texte) + `calculationError`, statut `calculated`.
- Une dépendance vers une cellule non supportée utilise la valeur calculée par Excel à l'import.

## Vérification
- 25 tests ajoutés (`tests/formula-runtime-essentials.test.mjs`) ; suite `excel_engine` : 76/76.
- Comparaison croisée avec LibreOffice sur 125 formules : 117 identiques ; les 8 écarts sont soit des particularités de LibreOffice (ex. `LEN(TRUE)`, `CONCATENATE` avec booléen), soit un cas documenté (plage multi-cellules), soit un cas limite non tranché (`COUNTIF` d'un critère numérique sur du texte numérique). **Non vérifié contre Microsoft Excel lui-même.**
- Chaînes de 5 000 cellules dépendantes (dans les deux sens) sans débordement de pile.

## Limites
Voir « Formules recalculées par le runtime (v0.7.168) » dans `excel_engine/README.md` : pas de matrices dynamiques, pas de noms définis, `OFFSET`/`INDIRECT`/dates non recalculés.

## Autre
`studio/src/excel-import-browser.ts` : ajout de `SUMIFS`, `COUNTIFS`, `SUBTOTAL` à la table de traduction (alignement sur `formula-translator.mjs`).
