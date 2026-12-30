# BERKIOS GRAPHIC v0.7.146 — Actions Excel et liaisons de composants

## Ajouts

- Nouveau module `excel_engine/src/studio-bindings.mjs` pour relier explicitement un composant BERKIOS à une cellule d'une feuille convertie.
- `bindExcelComponent()` synchronise une cellule vers une propriété du composant.
- `updateExcelFromComponent()` propage une saisie utilisateur vers la cellule liée, puis le runtime recalcule les formules et actualise les tables.
- `executeExcelAction()` autorise uniquement `excel-read`, `excel-write`, `excel-recalculate` et `excel-save`.
- `refreshExcelBindings()` permet de rafraîchir toutes les liaisons après chargement ou recalcul.
- Les actions arbitraires et l'exécution de VBA ne sont pas autorisées par cet adaptateur.

## Validation

- `cd excel_engine && node --test tests/*.test.mjs` : 8 tests réussis.
- Tests couvrant lecture/écriture, recalcul d'une formule dépendante, rafraîchissement des composants, mode lecture seule et refus d'action inconnue.

## Limites

Ce lot fournit l'adaptateur runtime et son contrat de test. Il ne prétend pas que chaque type de composant de l'interface graphique du Studio est automatiquement raccordé : le renderer du Studio doit appeler ces fonctions lors du chargement, des saisies et des événements. La couverture Excel/VBA reste partielle et doit être validée sur de vrais classeurs.
