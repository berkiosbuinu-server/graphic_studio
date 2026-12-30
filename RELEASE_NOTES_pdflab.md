# pdfLab — bibliothèque de génération de PDF

Voir CHANGELOG (« Ajout — pdfLab ») et `libraries-repo/docs/pdflab.md`.

Contenu : moteur `pdflab/` (canvas, platypus, graphiques, Code128, **QR**, **AES-128**, **formulaires**, TTF + **OTF**, PNG/JPEG dont **Adam7**), bibliothèque `pdflab` (44 commandes), commande native `pdf`, moteur du protocole + client Flutter, application « Atelier PDF », exemple `.berkios.json`.

Tests : moteur 20 (`node --test pdflab/tests/`), Studio 5, protocole 3. QR vérifiés par décodage (OpenCV), PDF chiffrés par qpdf/poppler, PNG entrelacés comparés pixel à pixel.
Non vérifié ici : compilation Dart du client Flutter (pas de SDK).
