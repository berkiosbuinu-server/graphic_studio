# Cartes par code — boucle `cartes` et composants créés par code

- **Nouveau** : `cartes "groupe" pour "$i" de 1 a N … ` + corps en retrait, et 11 commandes de création de composants (`panneau`, `label`, `bouton`, `champ`, `case-a-cocher`, `interrupteur`, `liste-deroulante`, `curseur`, `composant`, `composant-supprimer`, `cartes-supprimer`). Catalogue : 803 → 815 commandes (catégorie « Composants par code »).
- **Studio** : analyseur à blocs (corps indenté), composants temporaires par interface affichés en aperçu, jamais enregistrés ; un seul redessin par boucle.
- **Flutter** : même fonctionnalité dans l'interpréteur Dart (`berkios_builder.dart` embarqué dans l'application) ; hôte généré `spawnWidget` / `despawnWidgets` / `spawnCommit`. ⚠ Non compilé dans cet environnement (pas de SDK Dart).
- **Exemple** : `examples/application/utilisateurs-cartes-par-code.berkios.json` (96 composants cachés et plus de 430 lignes de code en moins).
- **Tests** : +21 (`component-cards.test.ts`), +5 (`example-utilisateurs-cartes.test.ts`), +7 Bridge (`script-cards-dart.test.mjs`). Les 10 échecs Studio et 5 échecs Bridge déjà présents dans l'archive reçue sont inchangés.
- Documentation : `docs/CARTES_PAR_CODE.md`, `formation/08-cent-nouvelles-commandes.md` régénéré.
