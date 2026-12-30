# BERKIOS GRAPHIC v0.7.104 — Correction du code Dart généré

## Correctifs
- Échappement de `$` dans une chaîne Dart du validateur `pour-chaque`.
- Remplacement de `st.line` par `c.st.line` dans la commande `virtual-delete-folder`.
- Ajout des imports `file_picker` et `path_provider` au `main.dart` généré.
- Tests de non-régression couvrant les quatre causes relevées dans les journaux de compilation.

## Validation
Les tests automatisés JavaScript vérifient le contenu généré. La compilation Flutter Windows réelle doit être confirmée sur une machine disposant de Flutter, Dart et Visual Studio Build Tools.
