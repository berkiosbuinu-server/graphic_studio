# BERKIOS GRAPHIC v0.7.125 — première tranche du runtime système

- Ajout du module `bridge/system-commands.mjs` avec une liste blanche de commandes explicites.
- Ajout de `POST /api/system/execute`, protégé par l'authentification Bearer existante du Bridge.
- Implémentation de commandes de fichiers limitées au workspace, d'informations système en lecture seule, de hachage SHA-256, de Base64, de génération de secrets et de normalisation/sécurisation de chemins.
- Pas d'exécution shell arbitraire. Les commandes non prises en charge retournent HTTP 501 plutôt que de simuler une exécution.
- Ajout de tests pour création/lecture/ajout de fichier, hachage, refus de traversal, protection de variables sensibles, Base64 et commandes non activées.

## Limites connues

Cette étape active un sous-ensemble des 100 commandes dans le Bridge Node.js. Elle ne fournit pas encore de parité Flutter/Web/native pour les commandes système, et les opérations qui demandent des permissions OS restent désactivées.
