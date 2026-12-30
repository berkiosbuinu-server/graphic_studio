# pdfLab

Génération de PDF en JavaScript (ESM, sans dépendance), API inspirée de ReportLab : `Canvas`, `SimpleDocTemplate`/`BaseDocTemplate`, `Paragraph`, `Table`/`TableStyle`, `ListFlowable`, `KeepTogether`, `TableOfContents` (`multiBuild`), `Drawing` + graphiques, `Code128`, QR code, chiffrement AES-128, formulaires AcroForm, polices TrueType et OpenType/CFF, images PNG (dont entrelacées)/JPEG.

- Sources : `src/` — bundle : `npm run build` → `dist/pdflab.js` (IIFE, `window.pdfLab`) et `dist/pdflab.mjs`
- Tests : `node --test tests/pdflab.test.mjs`
- Documentation : `../libraries-repo/docs/pdflab.md` — application : `../examples/application/pdf/`
