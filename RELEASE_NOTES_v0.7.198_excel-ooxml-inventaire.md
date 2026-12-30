# BERKIOS GRAPHIC v0.7.198 — Import Excel complet, étape 1/10 : lecteur OOXML et inventaire

## Objectif
Importer « toutes les données du classeur » : macros VBA, graphiques, dessins, ActiveX, zones d'impression, rendu fidèle. SheetJS Community n'en lit rien ; cette étape pose la fondation et **empêche toute perte silencieuse**.

## Changements
- `excel_engine/src/xml-lite.mjs` : analyseur XML sans dépendance (noms locaux, entités, CDATA ; DOCTYPE/entités externes jamais résolus ; profondeur et nombre de nœuds bornés).
- `excel_engine/src/zip-reader.mjs` : `listZipEntries` (sans décompression), limite par entrée configurable (`maxEntryBytes`), ZIP64 refusé avec un message explicite.
- `excel_engine/src/ooxml-reader.mjs` : `readOoxmlPackage` inventorie projet VBA (empreinte SHA-256, signature), graphiques (types, titre, séries/références), dessins (formes, connecteurs, groupes imbriqués, images, SmartArt, ancrages deux/une/absolu), ActiveX (classe Forms 2.0, binaire), contrôles de formulaire (type, cellule liée, plage), zones et titres d'impression, mise en page, en-têtes/pieds, sauts de page, volets figés, formats conditionnels, validations, sparklines, tableaux, commentaires, tableaux croisés, objets OLE, médias. `buildCoverage` / `coverageDiagnostics` produisent la matrice de couverture.
- `converter.mjs` : `project.excelPackage = { inventory, coverage }`, diagnostics `OOXML_*_NOT_REPRODUCED`, et **conservation de l'archive d'origine** (`excelImport.original`, option `preserveOriginal` : auto / sidecar / embed / none).
- CLI : `--keep-original[=auto|sidecar|embed|none]` et affichage de la couverture.
- Fixture réelle `tests/fixtures/ooxml-rich.xlsm` (générée par `make-ooxml-rich.py`).

## Vérifications
- `node --test excel_engine/tests/ooxml-reader.test.mjs` : 18 réussis.
- Suite Excel Engine complète : 353 tests, 351 réussis ; les 2 échecs (COUNTIF, VLOOKUP dans `formula-runtime-essentials`) existaient avant ce lot.

## Limites
- Aucune famille n'est encore reproduite (statut `inventoried`) : étapes 2 à 8.
- `.xls` binaire non inventorié ; ZIP64 non pris en charge.
- Les GUID ActiveX sont ceux de Forms 2.0 ; à valider sur des classeurs Excel réels (la fixture est synthétique).
- Import navigateur (`studio/src/excel-import-browser.ts`) pas encore branché : étape suivante.
