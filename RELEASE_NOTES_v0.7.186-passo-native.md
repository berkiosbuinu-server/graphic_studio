# BERKIOS GRAPHIC v0.7.186 — Passo Native

- Passo est limité à PBKDF2-HMAC-SHA256 via `node:crypto`.
- Suppression des dépendances `bcrypt` et `argon2` du paquet Passo.
- Suppression des commandes de hachage bcrypt et Argon2 du registre Bridge.
- Valeurs par défaut : 600 000 itérations, sel aléatoire de 16 octets, clé dérivée de 32 octets.
- Vérification en temps constant avec `timingSafeEqual`.
- Authentification username/password, stockage SQLite des comptes et sessions opaques, expiration, révocation et limitation des tentatives.
- Documentation et exemples Berkios actualisés.
- SQLite utilise `node:sqlite` (Node.js 22+), sans pilote externe. Sur les versions Node où cette API est expérimentale, le runtime peut afficher un avertissement.

Validation locale : tests Passo et commandes Bridge ciblées exécutés sous Node.js 22.16.0. Les tests ciblés passent ; la compilation complète Studio/Flutter n'a pas été exécutée.

Commandes Bridge ajoutées : `passo-utilisateur-enregistrer`, `passo-authentifier`, `passo-session-verifier`, `passo-session-revoquer`. Chaque workspace conserve sa base dans `.berkios/passo-auth.sqlite`.
