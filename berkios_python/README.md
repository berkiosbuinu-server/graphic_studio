# berkios_python — pont Python ↔ BERKIOS Studio

`berkios_python` permet d'ouvrir un projet Python existant dans l'écosystème BERKIOS sans réécrire ni déplacer son code source.

## Frameworks ciblés
- **Flet** : détection des imports, des fonctions et des appels UI `ft.*` / `page.*`.
- **PySide6** : détection des imports Qt, classes et appels de widgets Qt.
- **Python standard** : inventaire des modules et point d'entrée.

## Utilisation
Depuis la racine du dépôt :

```powershell
python -m berkios_python inspect "C:\Projets\MonApp"
python -m berkios_python import "C:\Projets\MonApp"
python -m berkios_python validate "C:\Projets\MonApp\.berkios"
python -m berkios_python run "C:\Projets\MonApp"
```

L'import crée `.berkios/project.json` et `.berkios/analysis.json` dans le projet. Le code, les ressources et les dépendances ne sont pas convertis ni modifiés. Le manifeste donne au Studio un contrat stable pour ouvrir le projet, afficher les fichiers, détecter le framework et lancer le point d'entrée.

## Limites de cette première phase

- L'analyse est statique et n'exécute jamais le code importé.
- Le Studio peut éditer les fichiers Python et lancer le projet dans un terminal isolé/contrôlé ; l'exécution lance du code arbitraire du projet et doit donc être explicitement déclenchée par l'utilisateur.
- Les écrans Flet/PySide6 sont inventoriés, mais pas encore reconstruits automatiquement en composants natifs du concepteur visuel BERKIOS. Le round-trip visuel nécessite un adaptateur de composants par framework.
- Les environnements virtuels, secrets et fichiers volumineux sont ignorés par l'analyse. Les dépendances restent gérées par `requirements.txt` ou `pyproject.toml`.

## Contrat de manifeste

Schéma : `berkios.python.project/v1`. Frameworks possibles : `flet`, `pyside6`, `python`. `entrypoint` est relatif à la racine source. `capabilities.visual_designer_roundtrip` reste `false` tant que l'adaptateur visuel correspondant n'est pas disponible.

## BERKIOS PYTHON ENGINE — gestion des bibliothèques externes

Le moteur partagé est piloté par le Bridge (`bridge/python-engine.mjs`). Le catalogue est déclaré dans `PYTHON_CATALOG` et expose les noms de paquets pip distincts des noms d'import Python (ex. paquet `Pillow`, import `PIL`). Le Bridge détecte Python 3.10+, expose le catalogue, vérifie les imports, installe les paquets catalogués dans un environnement géré BERKIOS et peut exécuter explicitement un fragment Python.

L'environnement géré est créé sous `~/.berkios/python/env` (ou `BERKIOS_PYTHON_HOME`). Le développeur peut utiliser l'interpréteur système tant que cet environnement n'a pas été créé. Une fois créé, l'environnement BERKIOS est prioritaire.

Routes Bridge authentifiées : `/api/python/status`, `/api/python/catalog`, `/api/python/installed`, `/api/python/install`, `/api/python/remove`, `/api/python/execute`, `/api/python/analyze`.

**Important :** l'exécution Python est du code arbitraire et doit être déclenchée explicitement par le développeur. L'intégration directe de blocs Python dans le langage des composants BERKIOS et le bundling autonome du runtime dans les applications compilées restent à implémenter ; le catalogue et l'installation ne signifient pas encore qu'un build final embarque automatiquement ces bibliothèques.
