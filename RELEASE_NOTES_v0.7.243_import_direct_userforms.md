# BERKIOS GRAPHIC v0.7.243 — Import direct des UserForms (sans Excel)

## Changement
Importer un `.xlsm` reconstruit maintenant ses UserForms directement depuis `xl/vbaProject.bin`, dans le Studio comme en CLI : plus d'export `.frm`/`.frx` par Excel, plus de script externe.

Chaîne : `readVbaProject` → `decodeUserFormDesigners` (MS-OFORMS) → `buildFrmSource` → `parseUserForm` → `generateInterfaces` (inchangés) → interface BERKIOS modale avec ses widgets.

## Fichiers
- `excel_engine/src/msforms-designer.mjs` (+ `.d.mts`) : décodeur du designer (sans dépendance, utilisable dans le navigateur).
- `excel_engine/src/userform-binary-import.mjs` (+ `.d.mts`) : liaison décodeur ↔ chaîne d'import ; règle de complétude.
- `excel_engine/src/converter.mjs` : utilise les formulaires décodés ; `vbaComplete` n'est vrai que si chaque designer est entièrement décodé.
- `excel_engine/src/workbook-startup.d.mts` : types pour l'import navigateur.
- `studio/src/excel-import-browser.ts` : lit `vbaProject.bin` (via `wb.vbaraw` de SheetJS), traduit les modules, décode les UserForms, propose l'interface de démarrage.
- `studio/vite.config.ts` : alias vers `studio/node_modules/cfb` (Vite résout `cfb` depuis `excel_engine/src/`, où il n'est pas installé) et pré-bundling.
- `studio/package.json` / `package-lock.json` : dépendance `cfb ^1.2.2` (mêmes versions et empreintes que `excel_engine`).
- `excel_engine/tests/msforms-designer.test.mjs` (20 tests), `tests/userform-binary-import.test.mjs` (5 tests), fixtures réelles `tests/fixtures/facture-userform1/`.
- `tools/excel-vba/VbCodeExtractor.py` : extracteur COM Python (corrigé, `Decimal` JSON), conservé comme outil de vérification.

## Résultat sur FACTURE_AUTOMATISEE.xlsm (flux réels produits par Excel)
`UserForm1` : 5 contrôles reconstruits (2 Label, 2 TextBox, 1 CommandButton « SE CONNECTER »), positions et tailles, police Tahoma, gestionnaire `commandbutton1_click` conservé, interface BERKIOS générée avec 2 `label`, 2 `input`, 1 `button`.

## Limites assumées (voir RELEASE_NOTES_msforms-designer-parser.md)
- Seules les classes Label, TextBox et CommandButton sont vérifiées. CheckBox, ComboBox, ListBox, Frame, MultiPage, Image… sont signalées (`OFORMS_CLASS_UNVERIFIED`) et jamais devinées ; le formulaire reste « partiel ».
- Propriétés de TextBox (Text, MaxLength, PasswordChar…), couleurs, tailles de police en points : conservées en brut ou marquées non vérifiées.
- L'image de fond n'est pas écrite en `.frx` (métadonnées seulement dans `backgroundPicture`).
- Étendre la couverture : exporter un classeur avec `tools/excel-vba/export-vba-project.ps1`, comparer au décodeur, puis ajouter la fixture.

## Vérification
`excel_engine` : 356 tests, 348 passent (+25 vs v0.7.242). Les 8 échecs observés dans l'environnement de préparation viennent des paquets `cfb`/`xlsx` non installés (6 fichiers) et de 2 tests de formules (COUNTIF, VLOOKUP) déjà en échec dans la v0.7.242 ; à relancer après `npm install`. Le flux complet `.xlsm` → projet BERKIOS (CLI et Studio) n'a **pas** pu être exécuté sur le vrai classeur dans cet environnement (pas de `cfb`/`xlsx`, pas de Studio construit) : à valider en important FACTURE_AUTOMATISEE.xlsm. Typecheck du Studio : aucune erreur nouvelle.
