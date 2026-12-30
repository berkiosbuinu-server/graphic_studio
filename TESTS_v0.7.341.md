# Vérification v0.7.341

## Suite Bridge complète

Commande exécutée : `NODE_OPTIONS=--experimental-strip-types node --test bridge/tests/*.test.mjs`

- 397 tests exécutés
- 393 réussis
- 0 échec
- 4 ignorés

## Générateurs synchronisés

- `node scripts/generate-site-datatable.mjs --check` : réussi.
- `node --experimental-strip-types scripts/generate-dart-script-tables.mjs --check` : réussi.
- `node scripts/sync-system-command-registry.mjs --check` : réussi.
- `node --check bridge/generator.mjs` : réussi.
- `node --check bridge/python-build.mjs` : réussi.
- `node --check bridge/templates/python-engine-1.4/web/berkios_python_runtime.js` : réussi.
- `python -m py_compile bridge/templates/python-engine-1.4/android/app/src/main/python/berkios_runtime.py` : réussi.

## Corrections principales

- Tables DataTable générées remises à jour.
- Tables d'alias et de commandes Dart régénérées depuis les sources TypeScript.
- Registre JSON du compilateur synchronisé avec le registre Bridge.
- Exemple carnet de dépenses absent recréé depuis `scripts/build-cent-commandes-example.mjs`.
- Dispatch Dart `gcdextra` ajouté.
- Assertions DataGrid mises à jour pour la signature Flutter réellement générée.

## Limites

- Node de l'environnement : 22.16 ; le projet exige 22.18+. Le flag `--experimental-strip-types` est propagé via `NODE_OPTIONS` pour la suite complète.
- Flutter/Dart non disponibles dans l'environnement de préparation ; `flutter analyze` et `flutter build` non exécutés ici.
- Les 4 tests ignorés sont conservés comme tels par la suite.
- `pdf/pdflab` n'est pas encore raccordé au runtime Dart natif ; il reste pris en charge par le runtime JavaScript du Studio/BRP.
