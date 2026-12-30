# BERKIOS GRAPHIC v0.7.43 — actions natives d’aperçu

## Fonctionnalités
- Le bouton de thème clair/sombre bascule maintenant l’apparence de la scène d’aperçu.
- Les boutons de verrouillage et de mode lecture seule désactivent/réactivent les champs et actions de données de l’aperçu.
- Le bouton de copie rapide rassemble les valeurs des contrôles liés et copie le résultat dans le presse-papiers, avec une solution de repli pour les contextes non sécurisés.
- Le bouton de partage de rapport utilise l’API Web Share lorsque disponible et propose un partage par e-mail sinon.
- Les erreurs de permissions et l’annulation du partage sont gérées sans interrompre le Studio.

## Vérifications
- `node --experimental-strip-types --test "tests/*.test.ts"` depuis `studio/` : 169 tests réussis.
- `npx tsc --noEmit -p studio/tsconfig.json` : réussi.
- Le build Vite complet doit être vérifié dans un environnement avec les dépendances installées (`npm ci`).

## Utilisation
Ajouter le composant correspondant dans « Actions & navigation », passer en mode Aperçu et cliquer sur le bouton. Le thème et le verrouillage s’appliquent à la scène d’aperçu; le partage et la copie dépendent des capacités et autorisations du navigateur.
