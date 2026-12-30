# BERKIOS GRAPHIC v0.7.197 — Mode Excel : le CRUD écrit dans le classeur

## Problème corrigé
En mode Excel, les formulaires et tableaux liés à un modèle utilisaient un stockage séparé (localStorage / SQLite) : les lignes déjà présentes dans le classeur n'apparaissaient pas dans le tableau, et un ajout, une modification ou une suppression ne revenait jamais dans les feuilles. De plus, « Valider le formulaire » refusait d'écrire dans un classeur importé sans le complément Office.

## Changements
- Nouveau `excel_engine/src/sheet-records.mjs` : lecture, ajout, modification et suppression de lignes directement dans la feuille du classeur converti (puis recalcul et reconstruction de `excelTables`).
  - Ajout : écrit sous la dernière ligne, recopie les formules des colonnes non saisies, conserve formats et styles, étend les plages `SOMME(D2:D10)` (même depuis d'autres feuilles) et repousse une ligne « Total » située juste dessous.
  - Suppression : les lignes du dessous remontent, les références sont ajustées comme dans Excel ; la dernière ligne restante est vidée (pas de `#REF!`).
  - Identifiant d'enregistrement : `row:<n>`.
- Studio : `listModelRecords`, `persistCreate/Update/Delete` utilisent le classeur quand le modèle correspond à une feuille (même nom, en-têtes reconnus). La validation du modèle (champs obligatoires, types, clé primaire) reste appliquée.
- Les tableaux liés se relisent après une modification dans la grille « Feuilles importées ».
- « Valider le formulaire et enregistrer » n'exige plus Office.js quand un classeur est importé.

## Vérifications
- `node --test excel_engine/tests/sheet-records.test.mjs` : 8 réussis.
- Studio : test de bout en bout (ajout / modification / suppression via les fonctions réelles de `main.ts`).
- Les 2 échecs COUNTIF/VLOOKUP de `formula-runtime-essentials` et les 2 tests « window.prompt » (599, 841) existaient avant ce lot.

## Limites
- Classeur Excel réellement ouvert via Office.js : non couvert (les enregistrements restent dans le stockage du modèle).
- Une feuille contenant des formules dans ses lignes de données est importée comme « grille » (lecture seule), donc sans modèle ni CRUD.
- Une suppression en cascade de plusieurs lignes d'un même modèle (relations avec intégrité) n'est pas encore adaptée aux identifiants `row:n`.
- Build Vite et essai manuel dans l'application desktop non exécutés.
