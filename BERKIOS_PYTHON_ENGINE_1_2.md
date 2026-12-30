# BERKIOS PYTHON ENGINE 1.2 — Cross-Platform Desktop Runtime

## Objectif

Permettre aux composants BERKIOS d'appeler du code Python avec un seul contrat de script, tandis que le Bridge prépare le runtime adapté à la plateforme desktop.

## Exemple

```text
quand clic :
    python :
        from PIL import Image
        image_path = {{berkios.image_path}}
        image = Image.open(image_path)
        image.convert("L").save("photo_grise.jpg")
    message "Image convertie."
```

`{{berkios.nom_propriete}}` est remplacé par un littéral JSON sûr avant l'exécution. Les variables de résultat disponibles sont `$python_sortie`, `$python_erreur` et `$python_ok`.

## Plateformes desktop

| Cible | Build Flutter | Runtime Python | Emplacement |
|---|---|---|---|
| Windows | `flutter build windows` | PyInstaller one-folder Windows | À côté de l'exécutable dans Release |
| Linux | `flutter build linux` | PyInstaller one-folder Linux | À côté du binaire dans `bundle/` |
| macOS | `flutter build macos` | PyInstaller one-folder macOS | `App.app/Contents/MacOS/python-runtime/` |

Le Studio ajoute les cibles Linux et macOS au menu de génération Flutter. Le Bridge prépare le dossier d'artefacts correspondant et copie le runtime au bon emplacement.

## Build natif obligatoire

PyInstaller n'est pas un compilateur croisé. Le runtime doit être construit sur le système et l'architecture cibles :
- Windows x64 sur Windows x64.
- Linux sur Linux pour l'architecture voulue.
- macOS sur macOS pour l'architecture voulue (Intel ou Apple Silicon).

Les builds de bibliothèques contenant des extensions natives peuvent nécessiter des bibliothèques système spécifiques à la distribution Linux ou à la version macOS.

## Android, iOS et Web

Ces plateformes ne sont pas déclarées compatibles avec le runtime PyInstaller desktop :
- Android : l'adaptateur envisagé repose sur CPython embarqué/Chaquopy, la résolution de wheels Android et un pont MethodChannel Flutter.
- Web : l'adaptateur envisagé repose sur Pyodide/WebAssembly, un chargement contrôlé du runtime et un pont JavaScript/Dart asynchrone. Les extensions natives non compilées en WebAssembly ne fonctionneront pas.
- iOS : l'adaptateur doit embarquer un framework Python compatible avec le sandbox et la signature Apple, et chaque bibliothèque doit être compatible iOS.

Le Bridge refuse les projets contenant du code Python sur Android/Web plutôt que de générer une application qui échouerait à l'exécution. iOS n'est pas une cible Flutter activée par ce patch.

## Sécurité et limites

- Les scripts Python sont du code développeur. Ne pas exposer `/api/python/execute` ou `/api/python/build` à un réseau public sans authentification et contrôle d'accès.
- Les blocs Python disposent d'une limite d'exécution de cinq minutes dans l'application desktop.
- Les bibliothèques sont résolues depuis le catalogue BERKIOS ; les imports externes non mappés bloquent le build.
- Les bundles macOS doivent être signés et notarisés après l'injection du runtime Python.
- Les dépendances très volumineuses (TensorFlow, PyTorch, OpenCV, SciPy) nécessitent des tests spécifiques.

## Vérifications de cette version

- Syntaxe Node/TypeScript vérifiée sur les modules Bridge/générateur.
- Tests Bridge Python : 10 réussis, 0 échec.
- Tests Studio du bloc Python : 4 réussis, 0 échec.
- Les plans Windows/Linux/macOS sont reconnus comme desktop ; Android/Web/iOS sont explicitement refusés par le builder desktop.
- Le build Vite/TypeScript complet et les builds Flutter natifs doivent être exécutés sur les machines correspondantes : les dépendances Studio ne sont pas installées dans l'environnement de préparation.

## Résultat de la suite élargie

Les suites ciblées Bridge Python + metadata engine passent (22/22) et les tests du bloc Python Studio passent (4/4). Une exécution de l'ensemble des tests Bridge a détecté 13 échecs dans des groupes non ciblés (notamment chargement TypeScript absent dans l'environnement, artefacts DataTable désynchronisés et un exemple de projet manquant). La suite complète n'est donc pas annoncée comme entièrement verte.
