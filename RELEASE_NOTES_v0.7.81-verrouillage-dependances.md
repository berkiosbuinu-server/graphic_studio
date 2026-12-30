# v0.7.81 — Verrouillage des dépendances

## Changements

- Les scripts de build Flutter utilisent `flutter pub get --enforce-lockfile` dès que `pubspec.lock` existe.
- Lors du premier build, si aucun `pubspec.lock` n'existe encore, le script lance `flutter pub get` pour créer le verrou officiel Dart.
- Les builds Windows, Android et shell ne font plus de mise à jour implicite des dépendances déjà verrouillées.
- Ajout de `update-dependencies.bat` et `update-dependencies.sh`, qui demandent confirmation et lancent explicitement `flutter pub upgrade`.
- La documentation explique la différence entre `berkios.lock` (extensions BERKIOS et contraintes déclarées) et `pubspec.lock` (versions exactes résolues par Dart).

## Vérifications

- Tests ciblés générateur/extensions/PDF : 35 réussis, 0 échec.
- Suite complète Bridge sous Node.js v22.16.0 : 89 réussis, 2 échecs dans les tests existants qui importent directement un fichier TypeScript (`component-script.ts`). Le `package.json` demande Node.js >=22.18 ; relancer la suite avec une version conforme.
- Compilation Flutter complète non exécutée dans cet environnement.
