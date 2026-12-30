# BERKIOS GRAPHIC v0.7.158 — Runtime des composants Excel

## Fonctionnalités ajoutées
- `activateExcelSheet` : activation d'une feuille et rafraîchissement des composants liés, avec distribution de l'événement `sheet.activate` déclaré.
- `getExcelCellView` : lecture normalisée de la cellule, de sa formule, de sa valeur calculée et de ses métadonnées pour la barre de formule et la zone Nom.
- `validateExcelInput` : validation sûre des listes, nombres entiers/décimaux, plages min/max, dates et longueurs de texte.
- `updateExcelComponent` : synchronisation d'un contrôle modifiable avec une cellule, recalcul des formules et distribution des événements `sheet.change` / `ui.change` approuvés.
- `filterExcelTable` : filtre non destructif de lignes par valeur, ensemble de valeurs ou intervalle numérique.
- `summarizeExcelTable` : agrégations de base de type tableau croisé dynamique (`sum`, `count`, `average`, `min`, `max`).
- Tests ciblés ajoutés pour les liaisons, formules, validations, filtres et agrégations.

## Sécurité et limites
- Les macros VBA importées ne sont jamais exécutées directement.
- Les événements doivent être explicitement activés et leurs actions doivent respecter la liste blanche du runtime.
- Les filtres et tableaux croisés dynamiques implémentent un sous-ensemble fonctionnel ; ils ne reproduisent pas encore toutes les options d'Excel.

## Vérifications
- `node --test excel_engine/tests/*.test.mjs` : 37 tests réussis.
