# BERKIOS GRAPHIC v0.7.262 — Classeur Excel embarqué dans les applications Flutter

## Contexte
Jusqu'à la v0.7.261, `workbookCommand` de l'application Flutter exportée levait « le classeur n'y est pas embarqué » : un projet importé d'Excel pouvait être généré, mais ses macros (connexion UserForm1, filtre, numéro de facture…) ne pouvaient pas s'exécuter.

## Ce qui change
- `bridge/generator.mjs` : `excelEmbedConfig(project)` ajoute à la configuration de l'application `excelWorkbook` (valeurs et formules seulement : ni styles, ni images, noms définis `#REF!` écartés), `excelTables` (ListObject) et `excelSheetStates`. Les composants conservent `excelCell` et `excelRange`. Un projet non importé d'Excel n'embarque rien.
- `bridge/runtime/berkios_excel_host.dart` (nouveau) : port Dart de l'hôte JS — `sheet.activate/visibility`, `cell.read/write/clear/select/offset`, `table.count/max/min/sum/average/row-add/cell-write/find/sort/filter/filter-clear`, `row.delete`, `workbook.save/path`, `app.quit/visible/option/speak`, `form.close`. Recalcul des formules par `berkios_formula_engine.dart` après chaque écriture.
- Les six fichiers Dart (magasin, moteur de formules ×4, hôte) sont copiés dans `lib/` de chaque projet généré.
- Application : la feuille active suit l'interface affichée (`Range("G6")` sans feuille) ; `interface-fermer` ramène à l'accueil ; `application-quitter` ferme la fenêtre.
- Affichage : étiquettes liées à une cellule et tableaux liés à une plage lisent le classeur embarqué ; le filtre du tableau (`table-filtrer`) est appliqué.
- Tests : `bridge/tests/generator.test.mjs` (+1, 37/37), `bridge/runtime/dart_tests/test/excel_host_test.dart` (5 tests Dart). Les attentes du test Dart ont été confrontées au même scénario sur l'hôte JS de référence.

## Limites (non masquées)
- **Jamais compilé ici** : pas de SDK Dart/Flutter dans l'environnement. Vérifié : structure Dart (`checkDartStructure`), tests Node, parité des scénarios avec l'hôte JS. À faire sur votre poste : `cd bridge/runtime/dart_tests && dart pub get && dart test`, puis `flutter build windows`.
- `sheet.print` / `sheet.export-pdf` (impression de la facture) : erreur explicite dans l'application exportée (pas de moteur d'impression de zone de feuille côté Flutter).
- Les modifications du classeur ne sont pas enregistrées entre deux lancements (`classeur-enregistrer` est sans effet) ; `dire` (synthèse vocale) et les options du ruban sont ignorés.
- Les saisies dans un composant lié à une cellule (`excelCell` sur un champ de saisie) ne réécrivent pas encore la cellule ; seule la lecture est branchée.
- Tri : comparaison de texte sans collation française complète (minuscules/majuscules seulement).
