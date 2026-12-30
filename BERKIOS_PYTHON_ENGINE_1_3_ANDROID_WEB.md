# BERKIOS PYTHON ENGINE 1.3 — Android & Web Runtime

## Objectif

La version 1.3 ajoute une couche de préparation des cibles mobiles et Web, en conservant le runtime desktop PyInstaller de 1.2.

| Cible | Technologie | État de cette livraison |
|---|---|---|
| Windows / Linux / macOS | PyInstaller one-folder | Conservé depuis 1.2 |
| Android | Chaquopy 17.2.0 + Flutter MethodChannel | Intégration Gradle, MainActivity et MethodChannel automatisée par le Bridge ; build natif à valider |
| Web | Pyodide 314.0.8 + JavaScript bridge | Script Pyodide chargé automatiquement dans index.html et adaptateur Dart relié à runPython ; la compatibilité Web complète du runtime applicatif reste à valider |
| iOS | Runtime Python embarqué dédié | Non inclus |

## Nouveau planificateur de cible

Le Bridge expose désormais :

`POST /api/python/platform-plan`

Exemple de corps :

```json
{
  "target": "android",
  "projectId": "mon-application",
  "sources": [
    { "name": "main.py", "language": "python", "code": "import numpy as np\nprint(np.arange(5))" }
  ]
}
```

Valeurs de `target` : `android` ou `web`.

Le résultat fournit les imports détectés, les paquets, les incompatibilités connues, le runtime choisi et les validations encore requises. Ce plan ne prétend pas qu'un paquet est installable sur toutes les ABI Android ou dans tous les navigateurs.

## Android — Chaquopy

Fichiers de référence :

- `bridge/templates/python-engine-1.3/android/app/src/main/python/berkios_runtime.py`
- `bridge/templates/python-engine-1.3/android/chaquopy.gradle.kts.fragment`
- `bridge/templates/python-engine-1.3/android/MainActivity.python-channel.kt.fragment`
- `bridge/templates/python-engine-1.3/android/berkios_python_android.dart`

Le Bridge réalise automatiquement les opérations suivantes dans le projet Flutter généré :

1. Ajouter Maven Central aux dépôts des plugins Gradle et déclarer Chaquopy 17.2.0.
1. Insérer le plugin Chaquopy 17.2.0 dans les fichiers Gradle racine et module.
2. Relever `minSdk` à 24 sans diminuer une valeur supérieure, et configurer les ABI `arm64-v8a` et `x86_64`.
3. Copier le runner Python et les fichiers `.py` du projet dans `android/app/src/main/python/`.
4. Raccorder automatiquement `MainActivity.kt` au canal `berkios/python`.
5. Modifier l'hôte Dart `runPython` pour appeler le canal Android.
6. Déclarer la permission Internet si absente.

Les paquets pip doivent être épinglés et validés sur les ABI ciblées. Commencer par `arm64-v8a`; ajouter `x86_64` après validation. Les wheels CPython de bureau ne sont pas interchangeables avec les wheels Android.

## Web — Pyodide

Fichiers de référence :

- `bridge/templates/python-engine-1.3/web/berkios_python_runtime.js`
- `bridge/templates/python-engine-1.3/web/berkios_python_web.dart`

Intégration :

1. Copier le fichier JavaScript dans `web/` du projet Flutter.
2. Charger `berkios_python_runtime.js` après le bootstrap HTML et avant l'application Flutter.
3. Importer `berkios_python_web.dart` uniquement dans l'implémentation Web via un import conditionnel.
4. Appeler `runBerkiosPythonWeb(code)` depuis l'hôte Web.
5. En production, servir Pyodide et ses wheels depuis le domaine de l'application si le fonctionnement hors ligne est requis.
6. Vérifier les en-têtes MIME, CORS, CSP, les chemins de base et la taille du bundle.

Le Bridge charge automatiquement `berkios_python_runtime.js` depuis `web/index.html` et relie `runPython` à l'adaptateur Dart Web. Le runtime appelle `loadPackagesFromImports` avant `runPythonAsync`. Cela couvre les paquets présents dans le dépôt Pyodide configuré, pas n'importe quel paquet PyPI.

**Limite de compatibilité Flutter Web :** le générateur existant utilise encore `dart:io`, `Platform`, des API de fichiers et plusieurs dépendances desktop dans le runtime applicatif. Le raccordement Pyodide est automatique, mais la compilation Web complète exige encore une couche d'abstraction pour les fichiers, le stockage local et les opérations système. Le Bridge doit afficher cette limite et ne pas annoncer le Web comme prêt pour tous les projets.

## Limites et sécurité

- Android et Web exécutent le code dans le processus ou le navigateur de l'application : seuls des projets et bibliothèques de confiance doivent être exécutés.
- Le code Python ne doit pas être considéré comme un bac à sable de sécurité.
- Les imports `subprocess`, `ctypes`, `tkinter`, accès OS et bibliothèques natives non portées sont incompatibles avec WebAssembly.
- TensorFlow, PyTorch et OpenCV ne sont pas annoncés comme pris en charge par cette version.
- Le runtime Web dépend du chargement du moteur Pyodide et des wheels. Un déploiement réellement hors ligne nécessite de les embarquer/servir localement.
- Les fragments Android sont des fragments à fusionner, pas des fichiers Gradle complets : ils ne remplacent pas la configuration Android générée par Flutter.
- La livraison 1.3 fournit les adaptateurs et le diagnostic de cible. Les builds Android et Web finaux doivent encore être exécutés et validés sur une machine de développement équipée des SDK correspondants.

## Sources techniques

- Chaquopy 17.2.0 : https://chaquo.com/chaquopy/doc/current/android.html
- Chaquopy version / compatibilité AGP : https://chaquo.com/chaquopy/doc/current/versions.html
- Pyodide usage : https://pyodide.org/en/stable/usage/index.html
- Pyodide API JavaScript : https://pyodide.org/en/stable/usage/api/js-api.html
