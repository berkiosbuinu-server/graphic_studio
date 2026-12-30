# Phase 2 — Cache de plages intra-recalcul

- Ajout d'un cache de plages dans une instance `Calculation`. Les références identiques d'une même feuille partagent une `RangeValue` matérialisée au lieu de reconstruire les mêmes matrices pour chaque formule.
- Le cache est limité à une session de recalcul complète; une nouvelle instance est créée pour le prochain recalcul, ce qui évite de conserver des valeurs obsolètes entre les écritures.
- Cette étape ne résout pas encore le coût O(nombre de formules × taille des plages) de SUMIF/VLOOKUP. L'indexation de critères et le recalcul incrémental restent les étapes suivantes.
- Tests et benchmark doivent être exécutés avec Node >= 22.18 dans le dossier `excel_engine`.
