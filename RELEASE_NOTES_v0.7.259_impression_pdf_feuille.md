# v0.7.259 — Impression et PDF d'une feuille (facture) + bouton Berkios AI relevé

## Problème
`ActiveSheet.PrintOut` et `ExportAsFixedFormat` étaient traduits en un simple `window.print()` : la boîte d'impression
affichait toute la fenêtre du Studio (ruban, panneaux, aperçu décalé) et le bouton flottant « ✦ Berkios AI ».
Le moteur ne connaissait ni la zone d'impression (`E2:G36`), ni le nom de fichier du PDF.

## Moteur (excel_engine)
- Import : chaque feuille conserve `print` (zones d'impression, titres, orientation, papier, échelle).
- Nouvelle commande `feuille-imprimer` (`xl-sheet-print`, action `sheet.print`) ; `ActiveSheet.PrintOut` est traduit en cette commande.
- `sheet.print` et `sheet.export-pdf` transmettent à l'hôte un travail d'impression `{ sheetName, area, orientation, paperSize, fileName }`.
  Le nom du PDF est celui du code VBA, sans chemin (ex. `Facture N°5.pdf`). Sans zone d'impression, la plage utilisée sert de repli.
- Sans hôte d'impression : erreur explicite, jamais de faux succès.
- Tests : `excel_engine/tests/sheet-print.test.mjs`.

## Studio
- Nouveau `studio/src/print-sheet.ts` : seule l'interface de la feuille active est imprimée, mise à l'échelle sur une page A4
  (portrait ou paysage selon la feuille) ; le nom de fichier proposé pour le PDF est celui demandé par le code.
- Les actions « Imprimer » des boutons, la commande `imprimer` et l'export PDF passent par ce module.

## Bouton Berkios AI
- Studio : relevé (88 px + zone sûre du bas), panneau relevé en conséquence, jamais imprimé (`@media print`).
- Applications Flutter générées : bouton flottant « Berkios AI » relevé (bas 88) avec boîte de dialogue vers `/v1/agent/run`.

## Limites connues
- Flutter : `imprimer` / `feuille-exporter-pdf` restent non pris en charge dans l'application générée (le classeur n'y est pas
  embarqué et aucun paquet d'impression n'est inclus). Le message d'erreur reste explicite.
- Le code Dart ajouté n'a pas pu être compilé dans l'environnement de travail (pas de SDK Flutter) : à valider avec `flutter analyze`.
