# BERKIOS GRAPHIC v0.7.289 — 50 commandes numériques + Berkrypt

## Nombres et calculs
- Ajout de 50 commandes numériques supplémentaires au composant `Nombres` : statistiques, trigonométrie, tests numériques, combinatoire, finances, conversions et probabilités.
- Catalogue du composant : 486 commandes au total.
- Génération de `formation/08-cent-nouvelles-commandes.md` depuis le catalogue.
- Tests du catalogue et du parseur : 186 tests, tous réussis.

## Bibliothèque native Berkrypt
- Nouveau package `libraries-repo/berkrypt`, compatible avec les opérations usuelles Python `bcrypt.gensalt`, `bcrypt.hashpw` et `bcrypt.checkpw`.
- Empreintes bcrypt standard `$2a$`, `$2b$` et `$2y$`; coût configurable (4–15), défaut 12.
- Six commandes Bridge : hacher, vérifier, générer un sel, valider une empreinte, lire le coût et vérifier si une mise à niveau est requise.
- Permission `security.password`; exécution Bridge uniquement.
- Dépendance `bcryptjs` déclarée dans le package : exécuter `npm install` dans `libraries-repo/berkrypt` avant d'utiliser les commandes.

## Limites
- Berkrypt est une implémentation JavaScript interopérable avec le format/API Python bcrypt, pas une copie du code source Python.
- Limite bcrypt de 72 octets UTF-8 respectée.
- Les tests Studio ne valident pas encore l'installation native Bridge ni l'interopérabilité réelle avec un environnement Python.

## Corrections après vérification
- `compiler/src/system-command-registry.json` : les 6 entrées `berkrypt-*` n'avaient que les libellés fr/en (test « quatre langues » en échec) ; elles reprennent maintenant la définition du Bridge (fr/en/es/sw). Les autres entrées du fichier sont inchangées.
- `bridge/tests/system-commands-extra.test.mjs` : compteurs mis à jour (235 commandes supplémentaires, 294 au total).
- Studio : la commande numérique `permutation` (P(n,k)) masquait la commande `permutation` de Randomy (3 tests Randomy en échec). Elle s'écrit désormais `arrangements "Résultat" n k` (alias anglais `n-permute-k` inchangé) ; `formation/08` régénérée.
- Berkrypt : `gensalt(rounds, '2a')` renvoyait toujours un sel `$2b$` (bcryptjs 3.x ignore le préfixe) ; le préfixe demandé est maintenant appliqué.
- `CHANGELOG.md` : entrée v0.7.289 ajoutée.

## Non vérifié / déjà en échec avant cette version
- Les tests Berkrypt n'ont pas pu être exécutés ici (`bcryptjs` non installable sans réseau).
- Bridge : 5 tests en échec sans lien avec Berkrypt — 4 liés au port Dart (n°16, 203, 204, 205 : interpréteur Dart non régénéré, exemple `11-carnet-depenses-100-commandes` absent) et 1 (n°247) parce que le registre du compilateur contient 104 commandes « browser » que le script `sync-system-command-registry.mjs` ne connaît pas (ne pas lancer ce script tel quel : il les supprimerait).
- `VERSION.txt` indique toujours 0.7.282.
