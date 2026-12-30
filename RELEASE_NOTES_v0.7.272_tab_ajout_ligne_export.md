# BERKIOS GRAPHIC v0.7.272 — « Tab ajoute une ligne » dans les applications Flutter exportées + build Windows

## Build Windows cassé depuis la v0.7.266 (corrigé)
`flutter build windows` échouait : « The method '_num' isn't defined for the type '_BerkiosRuntimeHomeState' » (7 appels : largeurs de
colonnes, interligne, bordures du tableau). `_num` n'existait que comme méthode statique du canevas de jeu (`_BerkiosGameCanvasPainter`) ;
en Dart, un membre privé n'est pas partagé entre classes. Le défaut est antérieur à ce correctif (mêmes 28 appels avant et après).
- `bridge/generator.mjs` : `_num` ajouté à la classe de l'application.
- `bridge/tests/dart-structure.mjs` : nouveau contrôle `checkPrivateCallScope` (méthode privée appelée hors de sa classe) ; test de
  régression qui échoue si `_num` disparaît de la classe de l'application. Il ne remplace pas `flutter analyze`.

## Cause
`bridge/generator.mjs` n'exporte vers Flutter qu'une liste blanche de propriétés de composant. `tableAddRowOnTab` et `tableCellEditing`
n'y figuraient pas : le Dart de la v0.7.271 les lisait (`table['tableAddRowOnTab']`), mais la configuration embarquée ne les contenait
jamais, donc l'option était inactive. Le test v0.7.271 ne contrôlait que le texte Dart, pas la configuration exportée.

## Correctifs
- `bridge/generator.mjs`
  - Export de `tableCellEditing` et `tableAddRowOnTab`.
  - Tableau lié à une plage du classeur embarqué (`excelRange`, ex. VENTE) : Tab sur la dernière cellule exécute `table.row-add` et la
    saisie d'une cellule exécute `table.cell-write` dans le classeur (jusqu'ici ces actions écrivaient dans la base SQLite, sans effet
    visible sur un tableau qui lit le classeur). Le focus passe sur la nouvelle ligne.
  - L'ordre « dernière ligne = la plus récente » (`reversed`) ne s'applique plus aux tableaux liés au classeur : l'ordre est celui de la
    feuille, donc celui de `table-trier` (sinon « croissant » s'affichait en décroissant).
  - Le bouton « + Ajouter une ligne » d'un tableau vide n'apparaît pas quand c'est un filtre qui masque toutes les lignes.
  - Correspondance des colonnes configurées avec les en-têtes du classeur sans tenir compte des accents ni des séparateurs
    (`numero_telephone` = « NUMERO TELEPHONE »). Avant, les colonnes téléphone, nom du client, TOTAL HT et NET COM de VENTE n'étaient pas affichées.
- `bridge/runtime/berkios_excel_host.dart` : `tableNameOfRange(feuille, plage)` (nom du ListObject d'une plage).

## Tests
- `bridge/tests/generator.test.mjs` : +2 tests (export dans la configuration embarquée ; chemin classeur, ordre, colonnes). Ils échouent
  sur le code précédent. Générateur : 46/46.
- `bridge/runtime/dart_tests/test/excel_host_test.dart` : +1 test Dart (`tableNameOfRange`, ajout de ligne, saisie).

## Limites (non masquées)
- **Jamais compilé ici** : pas de SDK Dart/Flutter. Vérifiés : structure Dart (`checkDartStructure`), tests Node, parité du scénario avec l'hôte JS.
  À faire : `cd bridge/runtime/dart_tests && dart pub get && dart test`, puis `flutter analyze` et `flutter build windows`.
- Un tableau lié à une plage sans ListObject déclaré n'est pas modifiable par Tab / saisie : un message d'erreur l'indique.
- D'autres options de tableau lues par le Dart ne sont toujours pas exportées (bordures, dimensionnement des colonnes, interligne, casse,
  responsive…) : `tableAutoFitRows, tableBorder*, tableColumnSizing, tableColumnWidths, tableLineHeight, tableMin/MaxColumnWidth,
  tableResponsiveMode, tableRowHeight, tableTextTransform, tableTextWrap`.
- Des suites sans lien échouaient déjà avant ce correctif (bridge : data-components, script-runtime, server-engine, system-commands-extra ;
  excel_engine : 8 tests).
