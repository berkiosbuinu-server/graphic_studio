# BERKIOS PYTHON ENGINE 1.1 — Dependency Scanner & Windows Runtime

## Ce que cette version ajoute

- Extraction des blocs `python:` depuis les scripts de composants BERKIOS et analyse des fichiers `.py`.
- Analyse AST des imports avec Python détecté par le Bridge.
- Résolution des imports vers le catalogue BERKIOS PYTHON.
- Génération d'un plan de dépendances et du manifeste `berkios.python.json`.
- Préparation d'un runtime Python autonome Windows via PyInstaller (one-folder), avec collecte des modules des dépendances transitives.
- Intégration du bloc `python:` dans l'interpréteur Dart des applications Flutter générées.
- Injection sûre des propriétés/variables BERKIOS avec `{{berkios.nom_propriete}}` dans le code Python.
- Exécution dans l'espace de travail de l'application, avec capture stdout/stderr et limite de 5 minutes.
- Copie du runtime à côté de l'exécutable Windows ; l'installateur Inno Setup l'inclut grâce à sa copie récursive.

## Exemple de code dans un composant BERKIOS

```text
quand clic :
    python :
        from PIL import Image
        image_path = {{berkios.image_path}}
        image = Image.open(image_path)
        image.convert("L").save("photo_grise.jpg")
    message "Image convertie."
```

L'indentation du bloc Python est conservée relativement à son indentation minimale. Le bloc Python est une seule instruction de composant. La forme `{{berkios.nom_propriete}}` injecte la valeur d'une propriété ou variable BERKIOS dans le code Python sous forme de littéral sûr (chaîne JSON/Python).

## Routes Bridge

Toutes les routes POST restent protégées par le jeton Bearer du Bridge.

- `POST /api/python/build-plan`
  - Corps : `{ "projectId": "image-editor", "target": "windows", "sources": [{ "name": "ImageEditor.bk", "language": "berkios", "code": "..." }] }`
  - Retourne imports, dépendances, imports externes non résolus, avertissements et exigences pip.
- `POST /api/python/build`
  - Même plan de sources, plus `outputDirectory` facultatif.
  - Prépare un runtime autonome dans le dossier de sortie.
- `POST /api/python/analyze`
  - Analyse les imports d'un fragment Python.
- `POST /api/python/execute`
  - Exécution locale explicite pour l'aperçu Studio.

## Build d'une application

Lors d'un `/api/generate` avec `buildTarget: "windows"` :
1. Le Bridge collecte les scripts des composants.
2. Il détecte les blocs Python et résout les bibliothèques du catalogue.
3. Il refuse le build si un import externe n'est pas mappé.
4. Il crée un environnement Python isolé pour le build, installe les paquets et PyInstaller.
5. Il génère `python-runtime/berkios-python-runtime/`.
6. Il génère `berkios.python.json`.
7. Après le build Flutter, il copie `python-runtime` dans le dossier Release Windows.
8. L'installateur Inno Setup inclut le runtime et ses dépendances.

## Limites actuelles à respecter

- Le packaging Python intégré est raccordé au générateur Flutter Windows desktop uniquement.
- Android, iOS, Web, les moteurs Native et Site ne sont pas déclarés compatibles avec les blocs Python dans cette version ; ils sont refusés au pré-build avec un diagnostic.
- Le build PyInstaller doit être effectué sur le système cible : Windows pour Windows, Linux pour Linux, macOS pour macOS. Pas de cross-compilation.
- TensorFlow, PyTorch, OpenCV et SciPy peuvent nécessiter des validations supplémentaires et des bibliothèques système.
- Le build PyInstaller réel, le build Flutter Windows et la compilation Dart doivent être validés sur un poste Windows équipé de Python 3.10+, Node 22.18+, Flutter et Visual Studio Build Tools.
- Le runtime exécute du code Python du développeur. Ne jamais exposer son exécution à un service distant non authentifié.

## Vérifications faites dans l'environnement de préparation

- `node --check` : moteur Python, scanner, Bridge, générateur et tests — réussis.
- Tests ciblés Bridge Python : 8 réussis, 0 échec.
- Tests des blocs Python dans le Studio : 4 réussis, 0 échec, dont le transfert d'une propriété BERKIOS vers Python.
- Plan réel Pillow : `from PIL import Image` résolu vers le paquet `Pillow`, sans import externe non résolu.
- Dart et Flutter n'étaient pas installés dans l'environnement de préparation : aucun build Flutter/Dart n'est revendiqué ici.


# BERKIOS PYTHON ENGINE 1.2 — Cross-Platform Desktop Runtime

## Plateformes desktop ajoutées

Le runtime PyInstaller est désormais raccordé aux builds Flutter desktop suivants :

- Windows : `flutter build windows`, runtime adjacent à l'exécutable dans le dossier Release.
- Linux : `flutter build linux`, runtime adjacent à l'exécutable dans `build/linux/x64/<mode>/bundle`.
- macOS : `flutter build macos`, runtime copié dans `App.app/Contents/MacOS/python-runtime`, adjacent au binaire Flutter.

Le Studio propose maintenant Windows, Linux et macOS comme cibles Flutter desktop. Les builds Python sont volontairement natifs : Windows doit être construit sous Windows, Linux sous Linux, macOS sous macOS. Les architectures CPU doivent également correspondre à la machine de build.

## Adaptateurs non desktop

Android, iOS et Web ne sont pas présentés comme compatibles par ce builder desktop :
- Android demande un runtime CPython intégré au projet Android (par exemple via Chaquopy), avec une résolution des wheels Android et une passerelle Flutter/Android.
- Web demande Pyodide/WebAssembly et un pont asynchrone JavaScript/Dart. Les bibliothèques natives Python ne sont pas automatiquement compatibles.
- iOS demande un framework Python embarqué et une chaîne de compilation/signature compatible App Store.

Le Bridge refuse donc les builds Android/Web qui contiennent du code Python au lieu de produire une application qui échouerait à l'exécution. iOS n'est pas encore une cible de build Flutter activée par ce projet.

## Signature macOS

Après injection de `python-runtime` dans le bundle `.app`, les applications macOS distribuées doivent être signées et notarisées avec la chaîne de signature Apple du distributeur. Une signature effectuée avant l'injection du runtime n'est plus suffisante.

## Tests ajoutés

- Vérification de l'éligibilité des cibles Windows/Linux/macOS.
- Vérification du refus explicite des cibles Android/Web/iOS par le builder desktop.
