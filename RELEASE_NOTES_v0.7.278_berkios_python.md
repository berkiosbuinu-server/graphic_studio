# v0.7.278 — BERKIOS Python Bridge (première phase)

Ajout du module `berkios_python/` pour préparer l'ouverture de projets Python existants dans BERKIOS Studio.

- Détection statique des projets Flet et PySide6 (imports, classes, fonctions, appels UI).
- Repérage du point d'entrée Python et inventaire des fichiers `.py`.
- Import non destructif : création de `.berkios/project.json` et `analysis.json`, sans déplacer ni réécrire le projet d'origine.
- CLI : `inspect`, `import`, `validate`, `run`.
- L'analyse ne lance jamais le code du projet ; l'exécution est une commande distincte, explicite.
- Tests unitaires : 3 réussis.

**Limite connue :** cette phase établit le pont d'import et le contrat de manifeste. L'édition source et le lancement depuis le Studio nécessitent le branchement de l'interface et du service d'exécution local. La conversion bidirectionnelle des interfaces Flet/PySide6 vers les composants visuels BERKIOS reste une phase ultérieure.
