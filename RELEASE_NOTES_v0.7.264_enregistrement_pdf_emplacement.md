# v0.7.264 — Choix explicite de l'emplacement d'export PDF

## Export PDF d'une feuille dans les applications Flutter générées

- Sur Windows, Linux et macOS, `feuille-exporter-pdf` ouvre maintenant le sélecteur natif « Enregistrer sous » via `FilePicker.platform.saveFile`.
- L'utilisateur choisit le dossier et le nom du fichier. L'extension `.pdf` est ajoutée si elle manque.
- Si l'utilisateur annule, aucun fichier n'est écrit et aucun message de réussite n'est affiché.
- Sur Android et iOS, le flux de partage natif reste utilisé, car le sélecteur de destination est géré par la feuille de partage du système.
- L'export ne modifie jamais le classeur `.xlsx` source.

## Précision sur les polices et les formats

Une police ne formate pas les nombres ou les dates. Une police Unicode fournit les glyphes nécessaires (accents, alphabets, symboles monétaires, etc.). Le formatage doit être assuré séparément par le moteur PDF, à partir des formats de cellule Excel (`numFmt`).

Le moteur PDF actuel conserve encore les limites suivantes : Helvetica intégrée, valeurs de cellule affichées sans interprétation complète de `numFmt`, et rendu sur une page. La prise en charge Unicode, les formats numériques/de dates et la pagination multi-pages restent des travaux distincts à réaliser ; ils ne sont pas déclarés comme déjà implémentés dans cette version.
