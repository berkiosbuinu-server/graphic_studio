# v0.7.351 — PDF et impression dans Flutter (A5)

- Nouveau `bridge/runtime/berkios_pdf.dart` : la commande `pdf` de BERKIOS CODE fonctionne dans l'application exportée (paquet `pdf`), mêmes verbes que pdfLab.
- L'interpréteur Dart route `pdf` vers l'hôte ; l'application générée branche `imprimer`/`apercu` sur `Printing.layoutPdf` et `partager`/`telecharger` sur `Printing.sharePdf`.
- Nouveaux verbes (pdfLab et Flutter) : `recu`, `ticket` (80 mm), `partager`.
- Non portés dans Flutter : graphique, champs de formulaire, proteger, sommaire (erreur claire).
- Tests : `bridge/tests/pdf-flutter.test.mjs` (parité des verbes, génération), `studio/tests/pdflab.test.ts`.
- Limite : Dart non compilé ici ; `flutter analyze` et un essai sur appareil (impression, partage) recommandés.
