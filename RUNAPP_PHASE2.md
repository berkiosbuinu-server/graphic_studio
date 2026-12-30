# Berkios RunApp — phase 2 : liaison Cloud / Flutter natif

## Changements supplémentaires

- Le renderer Flutter BRP accepte `onRunAppAction` et transmet les clics des widgets ayant `runtimeAction` au runtime hôte.
- Les événements de changement de widgets (`runtimeEvents`) peuvent être relayés au runtime VBA.
- `RunAppActionDispatcher` normalise les contrôles imbriqués en clés `Control.Property` pour le moteur Rust.
- `RunAppNativeSession` prend en charge les événements de UserForms et persiste le classeur JSON après recalcul ou macro.
- Correction de l'allocateur FFI Dart : la mémoire de `toNativeUtf8()` est libérée avec `malloc.free`, correspondant à son allocateur.
- Le script Android utilise `RUNAPP_ANDROID_JNILIBS` facultatif ; par défaut, il produit les bibliothèques sous `runtime/native/android/jniLibs`.

## Tests exécutés dans cet environnement

- `python -m compileall -q backend/app` : OK.
- `pytest backend/tests/test_runapp.py` : 3 réussis.
- `pytest backend/tests/test_runtime_client.py` : 6 réussis, 4 ignorés.
- Tests Node runtime client, binder VBA, événements et actions VBA : 16 réussis.
- `node --check` sur `runtime-client.mjs`, `runtime-macro-binding.mjs` et `converter.mjs` : OK.

## Non vérifié ici

- `cargo build` / `cargo ndk` : Cargo/Rust absents de cet environnement.
- `flutter analyze`, `flutter test`, APK Android et build Windows : Flutter/Dart absents.
- Le test d'un même vrai fichier métier `.xlsm` sur le serveur Cloud, Windows et un appareil Android reste à effectuer.

## Limite fonctionnelle à ne pas masquer

Le package conserve le classeur source, `vbaProject.bin` et les modules extraits sans les transpiler. Cela ne rend pas automatiquement toutes les API VBA/COM compatibles : le moteur Rust exécute le sous-ensemble VBA implémenté dans son interpréteur sandboxé. Les procédures ou objets non pris en charge doivent être signalés comme non compatibles, pas traduits silencieusement en Dart.
