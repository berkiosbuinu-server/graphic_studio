# BERKIOS PYTHON ENGINE 1.4 — Automatic Platform Integration

## Release

BERKIOS GRAPHIC STUDIO 2026 — `0.7.335`

La version 1.4 reprend le runtime desktop de la 1.2 et ajoute le raccordement automatique des runtimes Python Android et Web dans les projets Flutter générés.

## Android — Chaquopy automatisé

Quand un projet contient des sources Python et que la cible de compilation est Android, le Bridge :

1. analyse les imports avec le planificateur Python Android ;
2. vérifie les imports incompatibles connus (TensorFlow, PyTorch, OpenCV et autres modules non portés) ;
3. ajoute Maven Central aux dépôts des plugins Gradle si nécessaire ;
4. déclare Chaquopy `17.2.0` dans le Gradle racine et l'applique au module app ;
5. règle `minSdk` à 24 au minimum ;
6. configure les ABI `arm64-v8a` et `x86_64` ;
7. configure Python `3.13` et ajoute les paquets détectés dans le bloc `pip` ;
8. copie `berkios_runtime.py` et les sources Python autonomes dans `android/app/src/main/python/` ;
9. raccorde automatiquement `MainActivity.kt` au canal Flutter `berkios/python` ;
10. relie l'hôte Dart `runPython` à Chaquopy ;
11. ajoute la permission Internet si elle est absente.

La configuration est fusionnée dans le squelette Android produit par `flutter create`. Les fichiers Gradle ou Kotlin déjà personnalisés et incompatibles avec le modèle Flutter standard provoquent une erreur explicite plutôt qu'un écrasement silencieux.

### Compatibilité Android

Chaquopy 17.2.0 prend en charge Python 3.10 à 3.15, les versions Android Gradle Plugin 7.3 à 9.5 et Android API 24 minimum. BERKIOS utilise Python 3.13. Les paquets détectés sont ajoutés au bloc `pip`, mais chaque wheel doit être disponible pour la version Python et l'ABI Android visées. La disponibilité est confirmée lors de la compilation Gradle, pas par la seule analyse d'import.

Références :
- https://www.chaquo.com/chaquopy/doc/current/android.html
- https://www.chaquo.com/chaquopy/doc/current/versions.html
- https://www.chaquo.com/chaquopy/doc/current/faq.html

## Web — Pyodide et SQLite Web automatisés

Pour un projet Flutter Web avec Python, le Bridge :

1. copie `berkios_python_runtime.js` dans `web/` ;
2. injecte le script dans `web/index.html` avant le bootstrap Flutter ;
3. ajoute les adaptateurs Dart conditionnels Web et natifs ;
4. relie l'hôte Dart `runPython` à `berkiosPythonRuntime.run` ;
5. protège les tests `Platform.is*` avec `kIsWeb` pour éviter l'évaluation de getters de plateforme dans le navigateur ;
6. remplace l'import FFI SQLite par des adaptateurs conditionnels ;
7. ajoute `sqflite_common_ffi_web` ;
8. exécute `dart run sqflite_common_ffi_web:setup` automatiquement après `flutter pub get`, avant `flutter build web`. Cette commande génère `sqlite3.wasm` et le worker requis par SQLite Web.

Le runtime Pyodide utilise la version `314.0.8`. `loadPackagesFromImports` charge automatiquement les paquets connus du dépôt Pyodide. Il ne télécharge pas arbitrairement tous les paquets de PyPI. Le domaine de distribution peut être remplacé avec `globalThis.BERKIOS_PYODIDE_BASE_URL` défini avant le script runtime, afin d'héberger Pyodide localement.

Références :
- https://pyodide.org/en/stable/usage/api/js-api.html
- https://pyodide.org/en/stable/usage/loading-packages.html
- https://pyodide.org/en/stable/usage/downloading-and-deploying.html
- https://pub.dev/packages/sqflite_common_ffi_web

### Limites Web à conserver visibles

Le runtime BERKIOS existant comporte encore des opérations de système de fichiers (`File`, `Directory`, `Platform.environment`) et des fonctions desktop qui n'ont pas d'équivalent direct dans un navigateur. Les vérifications `Platform.is*` sont protégées et SQLite Web est configuré, mais l'import/export de fichiers, certains services de workspace et les accès locaux doivent être remplacés par des API navigateur (File Picker, téléchargements, IndexedDB ou stockage web) avant de déclarer toutes les fonctionnalités de l'application compatibles Web.

Pyodide est un environnement WebAssembly : les extensions CPython natives non compilées pour Emscripten, les processus système et les accès directs au système d'exploitation ne sont pas pris en charge.

## Sécurité

Chaquopy et Pyodide exécutent le code dans le processus de l'application ou dans le contexte du navigateur. `exec` n'est pas un bac à sable de sécurité. BERKIOS doit exécuter uniquement le code Python de projets de confiance, et ne doit jamais exécuter de code arbitraire reçu d'un utilisateur distant sans isolation dédiée.

## Tests réalisés pour cette livraison

- Syntaxe Node.js de `server.mjs`, `generator.mjs`, `python-platforms.mjs` et du runtime JavaScript Pyodide.
- Tests Bridge ciblés : extraction Python, planification de plateforme, builder desktop et analyse d'import.
- Les compilations Gradle Android et Flutter Web doivent être validées sur une machine équipée de Flutter, Dart, JDK et Android SDK. Ces outils ne sont pas présents dans l'environnement de préparation de cette archive.
\n\n## Sorties Python vers l’interface (Studio 0.7.336)\n\n`print("texte")` affiche un message BERKIOS. Pour écrire dans un composant, utilisez `print("texte", target="identifiant")` (ou `component=` / `to=`). Les sorties ciblées sont appliquées par le moteur BERKIOS via le même mécanisme que `set`. Les variables `$python_sortie`, `$python_erreur` et `$python_ok` restent disponibles.\n