# BERKIOS GRAPHIC v0.7.34 — Devises mondiales

## Améliorations
- Le type de champ `CURRENCY` propose des devises préconfigurées (CDF, USD, EUR, GBP, CAD, etc.) puis un catalogue de codes de devises ISO 4217.
- Les noms de devises et symboles sont affichés selon la langue principale du projet (`fr`, `en`, `es`, `sw`) via les API internationales du navigateur.
- La devise choisie est conservée comme code ISO (par exemple `CDF`, `USD`, `EUR`) pour éviter de stocker un symbole dépendant de la langue.
- Les champs existants avec une devise non listée restent sélectionnables et ne sont pas perdus.

## Note
La liste correspond aux codes ISO 4217 courants et comprend les codes de fonds et métaux pertinents. Les devises et codes peuvent évoluer selon les mises à jour ISO; le code stocké reste la référence, le symbole est seulement une présentation localisée. Les conversions de taux de change ne sont pas effectuées automatiquement : elles nécessitent une source de taux et une date de référence.
