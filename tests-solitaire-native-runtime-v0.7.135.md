# Validation Solitaire natif v0.7.135

## Automatisé
- JSON de `examples/solitaire.berkios.json` et `libraries-repo/libraries/mygame.bkl` analysé sans erreur.
- Tests Studio : 843 réussis, 0 échec.
- `tsc --noEmit` réussit ; la construction Vite n'a pas pu être terminée car les dépendances locales `vite` ne sont pas installées dans cet environnement.

## À faire sur une machine avec Flutter/Dart
1. Compiler une application Windows et une application Android.
2. Vérifier distribution/mélange des 52 cartes, pioche 1/3 et recyclage.
3. Tester coups légaux et illégaux, colonnes vides, fondations, retournement automatique.
4. Tester sélection par toucher/clic, annulation, score et victoire.

Le SDK Dart/Flutter n'est pas présent dans l'environnement de génération ; aucune compilation native n'est revendiquée ici.
