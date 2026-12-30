# BERKIOS GRAPHIC v0.7.77 — BERKIOS CODE dans l'application Flutter

Base : v0.7.76 (100 commandes) sur v0.7.75 Desktop Tauri.

## Problèmes corrigés (application « La brique qui avance »)
- **Aucun bouton ni action ne fonctionnait** : le runtime Flutter généré n'exécutait pas `widget.script`. Il embarque maintenant un interpréteur BERKIOS CODE complet (`bridge/runtime/berkios_script.dart`, copié dans `lib/berkios_script.dart` de chaque projet généré).
- **Le nom de l'interface s'affichait dans l'application** : la barre de titre `AppBar` est supprimée. Les interfaces secondaires (non principales) ont seulement un petit bouton « Retour ».
- **La fenêtre agrandie ne faisait pas grandir l'application** : sans ancrages, toute l'interface est mise à l'échelle avec la fenêtre (`FittedBox`). Les projets qui définissent des ancrages (moteur responsive v0.7.71) gardent leur comportement.

## Ajouts
- Interpréteur Dart : analyse (événements, `quand touche …`, `toutes les N ms`), 30 commandes historiques et 100 nouvelles, expressions arithmétiques sans `eval`, `{Composant}` / `{$variable}`, `si` / `sauf-si` / `repeter`, `attendre`, requêtes HTTP, JSON, dates, listes, validation.
- Hôte Flutter : lecture/écriture de tous les types de composants, positions (`avancer`, `placer`, `brique.x`), visibilité (y compris composants initialement masqués), activer/désactiver, couleur, animation, focus, presse-papiers, fichiers, dialogues Oui/Non et saisie, mémoire persistante (`stocker`, `lire`, `oublier`), touches clavier (avant les boutons, comme dans le Studio), minuteries, `quand chargement`.
- Dépendance ajoutée au projet généré : `crypto` (empreinte SHA-256).
- `scripts/generate-dart-script-tables.mjs` : génère les tables d'alias du Dart depuis le catalogue TypeScript (`--check` dans les tests).

## Limites connues
- `audio …` et `imprimer` : non pris en charge dans l'application générée (erreur explicite). Ils demanderaient les plugins `audioplayers` et `printing`.
- `telecharger` : dossier Téléchargements de l'utilisateur, ordinateur uniquement.
- `monnaie` : devises courantes uniquement ; `couleur` : hex et noms usuels uniquement.
- **Le Dart n'a pas pu être compilé ici** (pas de Flutter dans l'environnement de développement). Vérification faite : équilibre syntaxique, présence des 130 commandes, synchronisation des alias, implémentation complète de l'interface d'hôte, relecture manuelle. Si `flutter build` signale une erreur dans `lib/berkios_script.dart` ou `lib/main.dart`, envoyez le message : la correction est ciblée.

## Tests
- `bridge/tests/script-runtime.test.mjs` (7 tests) ; suites Bridge : 75 tests, Studio : 437 tests (1 échec préexistant sans rapport : `FilePicker…`).
