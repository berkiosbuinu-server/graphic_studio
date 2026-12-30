# v0.7.169 — Excel Engine : classeurs liés

## Objectif
Transformer un classeur Excel qui en lit d'autres en application **autonome** : les valeurs des classeurs liés sont embarquées dans le projet ; ni Excel ni le chemin d'origine du lien ne sont nécessaires.

## Nouveautés
- **Analyseur** : `[1]Feuil1!A1`, `'[2]Ma feuille'!$C$4`, `'C:\dir\[Livre.xlsx]Feuil1'!A1`, `[Livre.xlsx]Data!A:A`, plages et colonnes entières ; `[0]` = classeur courant ; `[1]!Nom` reconnu (non exécuté).
- **Lecture du fichier** (`src/external-links.mjs`, `src/zip-reader.mjs`, sans dépendance) : chemin cible, nom de fichier, feuilles et cache de valeurs de chaque lien de `xl/externalLinks`. L'index `[n]` est la position dans `<externalReferences>`. Les liens DDE/OLE sont ignorés avec un diagnostic.
- **Moteur** : une référence externe lit `excelWorkbook.externalWorkbooks`. Classeur ou feuille absent → `needs_review` (`external-workbook-missing`, `external-sheet-missing`) ; les dépendants gardent la valeur Excel d'origine. Aucune valeur inventée.
- **Import** : `--linked classeur.xlsx` (répétable) et rôle de bundle `linked-workbook` ; bilan `excelTranslation.externalLinks` ; diagnostics `EXTERNAL_LINK_*`. Un classeur sans lien produit le même projet qu'avant.
- **Runtime autonome** : `listExternalLinks`, `updateExternalLink`, `updateExternalLinkFromProject`, option `loadBerkiosProject(file, { linkedProjects })` : des classeurs qui se référençaient deviennent des projets qui se lisent mutuellement (le projet lié est recalculé avant lecture).
- **Traducteur** : les préfixes de classeur externe ne sont plus signalés `FORMULA_SPECIAL_REFERENCE` ; `externalWorkbooks` est ajouté au résultat. Les références structurées (`Table1[Col]`) restent signalées.
- **Studio** : le recalcul des feuilles importées reçoit les classeurs liés.

## Vérification
- `excel_engine` : 299 tests (282 existants inchangés + 17 nouveaux). `studio` : 864/867, mêmes 3 échecs `module-contracts` qu'en v0.7.168 ; aucune nouvelle erreur `tsc`.
- Les fixtures `.xlsx` des tests sont fabriquées à la main selon la structure OOXML documentée ; l'import complet est testé avec une bibliothèque `xlsx` simulée (`options.xlsx`).
- **Non vérifié** : un vrai classeur produit par Excel avec des liens, et la forme exacte des formules renvoyées par SheetJS pour les références externes (`cell.f`). À essayer sur un classeur réel avant de s'y fier.

## Limites
Lecture seule ; noms définis externes et références 3D externes non exécutés ; `.xls` : liens non lus ; le navigateur (`studio/src/excel-import-browser.ts`) n'importe pas encore les liens externes ; pas de mise à jour depuis le chemin d'origine (volontaire).
