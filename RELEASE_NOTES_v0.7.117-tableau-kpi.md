# v0.7.117 — Correction Tableau (colonnes) et KPI (liaison aux données)

- Générateur : `tableColumns`, `tableSearchable` et `tableSortable` sont désormais exportés vers l'application générée (ils étaient perdus, d'où des colonnes ignorées).
- Aperçu Studio : colonnes configurées appliquées aussi sans données, correspondance insensible à la casse/espaces, repli sur toutes les colonnes si aucune ne correspond ; liste des colonnes disponibles affichée.
- KPI : la valeur est calculée depuis le modèle lié (somme, moyenne, nombre, min, max) dans l'aperçu et se met à jour à chaque enregistrement ; listes de suggestion modèle/champ.
- Flutter : KPI et graphiques lisent aussi les nombres stockés en texte (valeurs de formulaires).
- Validation : les types de champs du Studio (INTEGER, DECIMAL, CURRENCY, PERCENTAGE…) sont acceptés pour modèles, KPI et graphiques.
