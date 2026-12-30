# v0.7.81 — Lecteur PDF natif

- Ajout du composant `pdfreader` au runtime Flutter généré.
- Sélection réelle de fichiers PDF avec `file_picker`.
- Affichage du document avec `pdfrx` / PDFium sur Windows, Android, iOS, macOS, Linux et Web.
- Nouvel exemple `examples/bibliotheques/05-lecteur-pdf-natif.berkios.json`.
- Les macros `pdfreader` restent des commandes de gestion d'état ; elles ne sont pas confondues avec le moteur de rendu PDF.
- Validation automatisée du contrat de génération Flutter.
