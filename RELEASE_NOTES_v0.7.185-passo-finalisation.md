# Berkios v0.7.185 — Finalisation Passo

- Ajout d'un exemple pédagogique complet d'inscription et de connexion.
- Ajout d'un guide d'installation et de test sous Windows et Linux.
- Ajout de tests du Bridge vérifiant l'enregistrement des commandes Passo et le chemin PBKDF2 de bout en bout.
- Renforcement de la validation des paramètres d'empreinte avant les opérations coûteuses afin de réduire les risques de déni de service via des empreintes manipulées.
- Ajout de tests conditionnels bcrypt/Argon2id : ils sont exécutés si les dépendances natives sont installées et ignorés explicitement sinon.

## Statut de validation de cette archive

Les tests PBKDF2 et Bridge sont exécutés avec succès dans l'environnement de préparation. L'installation npm des dépendances natives `argon2` et `bcrypt` n'a pas abouti dans l'environnement de préparation (délai dépassé). Les tests bcrypt et Argon2id sont donc ignorés et restent à exécuter sur Windows et Linux après `npm install`. Ne pas déclarer ces deux algorithmes validés en production avant cette étape.
