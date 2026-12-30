# v0.7.170 — Dates 1900 (séries 0 et 60), WEEKDAY, CHAR

## Corrections (`excel_engine`)
- `YEAR`, `MONTH`, `DAY` et `TEXT` reproduisent les particularités du système de dates 1900 d'Excel : série 0 = `00/01/1900` (`YEAR(0)`=1900, `MONTH(0)`=1, `DAY(0)`=0) et série 60 = faux `29/02/1900` (`DAY(60)`=29). Avant : 1899/12/31 et 01/03/1900. Les dates à partir du 01/03/1900 sont inchangées.
- `WEEKDAY` suit Excel avant le 01/03/1900 : le série 1 est un dimanche (`WEEKDAY(1)`=1, `WEEKDAY(0)`=7, `WEEKDAY(60)`=4). Avant : décalage d'un jour sur cette période.
- Nouveaux helpers `serialToYmd` et `serialWeekday` dans `formula-values.mjs`.

## Ajout
- `CHAR` (`car`) : caractère Windows-1252 de 1 à 255, `#VALUE!` hors plage. Permet de tester `TRIM`, qui ne supprime que l'espace ASCII (l'espace insécable `CHAR(160)` est conservé, comme dans Excel).

## Vérification
- `excel_engine` : 302/302 tests (3 ajoutés). `FONCTIONS_EXCEL.md` régénéré (98 fonctions).
- Résultats attendus écrits à la main d'après la sémantique d'Excel ; pas de comparaison automatisée avec Microsoft Excel. Le suite `studio` n'a pas été relancée.

## Limites
- `EDATE` / `EOMONTH` appliqués aux séries 0 à 60 n'ont pas été alignés sur les particularités de 1900.
