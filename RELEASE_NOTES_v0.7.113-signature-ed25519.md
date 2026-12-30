# BERKIOS GRAPHIC v0.7.113 — Signature Ed25519 des bibliothèques

- Le Bridge signe chaque publication de paquet avec Ed25519.
- La publication est bloquée si les clés de signature ne sont pas configurées.
- Le téléchargement vérifie la signature, l'empreinte de la clé publique, le manifeste, le reçu et les fichiers.
- Ajout du vérificateur autonome `bridge/scripts/verify-published-package.mjs`.
- Bridge version 0.7.43 ; Studio version 0.7.113.
- Les versions publiées restent immuables.

## Validation

Tests automatisés du Bridge, du compilateur et du Studio à exécuter avant livraison. Le vérificateur autonome doit être testé sur un téléchargement réel exporté en JSON. L'installation directe depuis le catalogue n'est pas encore raccordée à la vérification de signature, et cette version n'est pas déployée sur le serveur distant.
