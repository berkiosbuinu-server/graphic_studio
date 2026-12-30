# BERKIOS GRAPHIC v0.7.63 — Exemple d’application : calculatrice scientifique

## Décision d’architecture
La calculatrice scientifique est une **application d’exemple**, pas un composant du catalogue. Le catalogue conserve uniquement des briques réutilisables (boutons, labels, panneaux, champs, etc.).

## Exemple ajouté
- `examples/calculatrice-scientifique-flutter/` : application Flutter autonome multiplateforme.
- `examples/calculatrice-scientifique.berkios.json` : maquette importable dans le Studio, construite avec des composants génériques.
- Saisie visible dans l’écran, mise à jour du résultat quand l’expression est calculable, suppression du dernier caractère, effacement complet et validation.
- Opérations +, −, ×, ÷, modulo, puissance, parenthèses, pourcentage, racine carrée, sin, cos, tan (degrés), log, ln, π et e.
- Analyse d’expression dédiée, sans `eval`, priorité opératoire, erreurs explicites et tests documentés.

## Vérification
Exécuter les tests du Studio dans `studio` avec `npm ci` puis `npm test`. Pour l’application Flutter, dans `examples/calculatrice-scientifique-flutter`, exécuter `flutter pub get` puis `flutter run`.
