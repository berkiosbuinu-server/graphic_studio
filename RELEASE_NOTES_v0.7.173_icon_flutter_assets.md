# v0.7.173 — Ressources de bibliothèques d’icônes dans les applications Flutter

## Changements

- Le Bridge transmet désormais les ressources embarquées d’un paquet `.berkios` au générateur Flutter.
- Le générateur extrait les fichiers dans `assets/icon_libraries/<id>/` en refusant les chemins absolus, les séparateurs Windows et les traversées `..`.
- Les fichiers SVG peuvent être rendus hors ligne avec `flutter_svg`; cette dépendance n’est ajoutée que si un SVG référencé est présent.
- Les images de bibliothèque sont déclarées dans `pubspec.yaml` et affichées avec `Image.asset`.
- Les bibliothèques au format police peuvent déclarer leur famille et leur fichier dans `pubspec.yaml`; les glyphes avec `unicodeCodepoint` explicite sont rendus par `IconData`.
- Les tests couvrent l’intégration SVG et le rejet des chemins dangereux.

## Limites

- Cette étape intègre les ressources embarquées au générateur Flutter du Bridge. Le moteur Web/Electron et les autres cibles doivent encore recevoir leurs adaptateurs de rendu spécifiques.
- La génération a été validée par les tests Node du Bridge; aucun build Flutter natif n’a été lancé dans cet environnement.
