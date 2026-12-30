# Vérification v0.7.340

## Tests ciblés

- `node --check bridge/generator.mjs` : réussi.
- `node --check bridge/python-build.mjs` : réussi.
- `node --check bridge/templates/python-engine-1.4/web/berkios_python_runtime.js` : réussi.
- `python -m py_compile bridge/templates/python-engine-1.4/android/app/src/main/python/berkios_runtime.py` : réussi.
- `node --test bridge/tests/python-engine.test.mjs bridge/tests/python-persistent-runtime.test.mjs` : 13 tests réussis.
- Génération Flutter (tests de capture et contrats Chart/KPI) : réussie.
- Test direct du worker Python : variable réutilisée, valeur modifiée et handle de fichier conservé entre les requêtes.

## Suite Bridge complète

Exécution : `node --test bridge/tests/*.test.mjs`

- 388 tests exécutés
- 370 réussis
- 14 en échec
- 4 ignorés

Les échecs restants comprennent des vérifications de fichiers générés qui nécessitent Node 22.18+ / les scripts de génération TypeScript, des exemples absents de l'archive d'entrée, des divergences préexistantes dans les fichiers générés et quelques contrats de composants/commandes. Ils ne sont pas présentés comme des tests réussis.

## Non exécuté dans cet environnement

- `flutter analyze`, `dart analyze` et `flutter build` : SDK Flutter/Dart absent de l'environnement de préparation.
- `npm run build` : `studio/node_modules` absent ; l'environnement Node fourni est 22.16 alors que le projet exige Node 22.18+.
- Tests Android sur appareil/émulateur et tests Web dans un navigateur : non exécutés.
