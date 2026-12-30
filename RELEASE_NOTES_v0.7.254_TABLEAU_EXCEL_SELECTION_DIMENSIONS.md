# BERKIOS GRAPHIC v0.7.254 — Tableau Excel : dimensions et sélections

Cette évolution complète le composant `data.excel.tableau.cellules` :

- redimensionnement de la hauteur d'une ligne par glisser-déposer sur sa bordure inférieure ;
- double-clic sur la bordure d'une ligne pour un ajustement automatique estimé selon son contenu ;
- conservation des hauteurs personnalisées dans `tableRowHeights` ;
- clic sur un en-tête pour sélectionner toute une colonne ;
- clic sur la première cellule d'une ligne pour sélectionner toute la ligne ;
- conservation des propriétés avec le projet.

Les hauteurs sont bornées entre 18 et 240 px. Les dimensions non personnalisées continuent d'utiliser `tableRowHeight`.

## Vérification

La modification a été contrôlée par inspection des changements et vérification syntaxique du générateur JavaScript. La compilation TypeScript complète et les tests d'interaction navigateur doivent être exécutés dans l'environnement de développement Windows avec les dépendances installées.
