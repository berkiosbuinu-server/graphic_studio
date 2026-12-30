# v0.7.331 — BERKIOS PYTHON ENGINE (première intégration)

## Ajouts
- Moteur Bridge `bridge/python-engine.mjs` : détection de Python 3, inventaire du catalogue, vérification des imports, exécution explicite et installation/désinstallation de paquets autorisés.
- Catalogue initial de 15 bibliothèques : NumPy, Pandas, Matplotlib, Pillow, ReportLab, SciPy, TensorFlow, PyTorch, scikit-learn, OpenCV, Requests, FastAPI, openpyxl, python-docx et SQLAlchemy.
- Environnement Python BERKIOS géré dans `~/.berkios/python/env` (ou `BERKIOS_PYTHON_HOME`), créé à la demande et séparé de l'interpréteur système.
- Routes Bridge authentifiées `/api/python/status`, `/catalog`, `/installed`, `/install`, `/remove`, `/execute` et `/analyze`.
- Nouvelle section « Bibliothèques externes » dans Sources de données du Studio avec détection Python, catalogue et installation/désinstallation.

## Sécurité et limites
- L'exécution Python est une opération locale explicite et exécute du code arbitraire : n'exécuter que du code de confiance. Le Bridge authentifie les routes POST avec son jeton.
- Les installations sont limitées au catalogue intégré ; aucun nom de paquet arbitraire n'est accepté.
- Cette étape ne réalise pas encore l'intégration syntaxique d'un bloc Python dans un composant BERKIOS ni l'embarquement du runtime dans les builds finaux. Ces deux éléments constituent la prochaine étape obligatoire avant de déclarer l'usage mixte BERKIOS/Python disponible en production.
- La compatibilité mobile et le bundling des bibliothèques natives doivent être traités par cible et validés séparément.

## Syntaxe mixte BERKIOS + Python (aperçu Studio)

Le code d'un composant peut maintenant contenir un bloc Python indenté :

```text
quand clic :
    python :
        from PIL import Image
        image = Image.open("photo.jpg")
        image.convert("L").save("photo-gris.jpg")
    message "Image traitée par Pillow."
```

Le parseur BERKIOS conserve le bloc comme du code Python brut, puis le script de composant le transmet au Bridge. Les variables `$python_sortie`, `$python_erreur` et `$python_ok` exposent respectivement stdout, stderr/erreur et le statut. Le dossier de travail est l'emplacement de projet défini dans les paramètres du Studio lorsqu'il existe.

Ce pont fonctionne pour l'aperçu local du Studio. Le support dans les applications compilées autonomes nécessite encore un runtime Python embarqué et un adaptateur par cible ; le Studio ne doit donc pas annoncer ce support dans un build tant que cette phase n'est pas terminée.


## v0.7.332 — Dependency Scanner & Desktop Runtime Builder

- Ajout de `bridge/python-build.mjs` : extraction des blocs `python:` depuis le code des composants BERKIOS et lecture des fichiers `.py`.
- Ajout de `/api/python/build-plan` : analyse AST des imports, résolution vers le catalogue BERKIOS PYTHON, détection des imports externes non mappés et production d'un plan de dépendances.
- Ajout de `/api/python/build` : création d'un environnement isolé de build, installation des dépendances détectées et packaging d'un exécutable Python autonome via PyInstaller en mode one-folder.
- Génération de `berkios-python-manifest.json` et `berkios-python-lock.txt` dans le runtime distribué.
- Le build est limité à la plateforme hôte (Windows construit Windows, Linux construit Linux, macOS construit macOS). Les cibles mobiles sont explicitement refusées.
- Les bibliothèques natives volumineuses (TensorFlow, PyTorch, OpenCV, SciPy) génèrent un avertissement de validation spécifique.
- Le runtime généré est un exécutable auxiliaire pouvant exécuter des scripts Python et doit encore être raccordé au lanceur d'applications compilées BERKIOS pour une intégration complète du cycle de vie des composants.
- Sécurité : le runtime exécute du code du développeur. Il ne doit jamais exposer une exécution arbitraire via un endpoint non authentifié. Le build ne télécharge que les paquets du catalogue approuvé.


### Intégration du runtime dans les applications Flutter Windows

- `bridge/runtime/berkios_script.dart` reconnaît désormais le bloc `python:` dans les scripts exécutés par les applications générées, conserve son contenu brut et appelle `BerkiosScriptHost.runPython`.
- Le générateur Flutter implémente `runPython` : il lance le runtime autonome placé à côté de l'exécutable Windows, écrit le script temporaire et utilise l'espace de travail de l'application comme répertoire courant.
- Le flux `/api/generate` inspecte les scripts du projet avant build. Si du Python est détecté, il refuse explicitement Android/Web pour cette version et exige une machine de build Windows.
- Pour Windows, le Bridge prépare le runtime PyInstaller dans le projet, écrit `berkios.python.json`, puis copie le dossier `python-runtime` dans le dossier Release Flutter. L'installateur Inno Setup existant inclut récursivement ce dossier avec le reste de l'application.
- Les dépendances transitives des distributions Python sont également repérées via `importlib.metadata` pour améliorer la collecte PyInstaller.
- Validation locale : syntaxe Node vérifiée et 8 tests Bridge Python ciblés réussis. Dart/Flutter ne sont pas installés dans l'environnement de vérification ; la compilation Dart et le vrai build Windows doivent être exécutés sur le poste Windows de développement.

- Interopérabilité des valeurs : `{{berkios.nom_propriete}}` est remplacé par un littéral JSON sûr avant exécution Python, dans l'aperçu Studio et dans l'application Flutter Windows générée.


## v0.7.332 — Cross-platform desktop
- Le builder PyInstaller accepte Windows, Linux et macOS uniquement lorsque le build est effectué sur la plateforme hôte correspondante.
- Le générateur Flutter lance le runtime Python adjacent à l'exécutable sur les trois systèmes desktop.
- Le Bridge reconnaît les cibles Flutter `linux` et `macos`, prépare leurs artefacts et copie le runtime au bon emplacement (bundle Linux ou `Contents/MacOS` macOS).
- Le Studio expose les cibles Linux et macOS pour le moteur Flutter et les ajoute aux nouvelles applications desktop.
- Android/Web restent explicitement bloqués pour les projets Python jusqu'à livraison de leurs adaptateurs CPython Android et Pyodide Web ; iOS n'est pas déclaré pris en charge.

Validation v1.2 : 22 tests ciblés Bridge/metadata réussis, 4 tests Python Studio réussis ; syntaxe Node et TypeScript vérifiée. La suite Bridge complète a encore des échecs non ciblés (dépendances/artefacts existants) et aucun build Flutter natif n'a été exécuté ici.
