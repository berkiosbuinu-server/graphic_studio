# Berkios v0.7.190 — Finalisation Passo Native (2.0.1)

- Passo est déclaré comme bibliothèque **native** : `libraries/passo.bkl` (invalide au format macro, faisait échouer `libraries-repo` tests) est remplacé par `passo/passo.manifest.json`, qui liste les 13 commandes (2 manquaient : `passo-version`, `mot-de-passe-mise-a-jour-requise`).
- `dist/` régénéré : le catalogue pointait vers un `passo-1.0.0.bkl` inexistant.
- `PassoAuthStore` : `changerMotDePasse`, `revoquerSessionsUtilisateur`, `purgerSessions`, mise à niveau automatique des empreintes faibles à la connexion, identifiant invalide → réponse générique (plus d'exception).
- Documentation purgée des références Argon2/bcrypt ; installation sans `npm install`.
- Tests : 14 tests Passo (dont cohérence manifeste ↔ registre du compilateur), tests Bridge Passo.

Non exécuté : build Studio/Flutter complet. Commandes Passo disponibles côté Bridge uniquement.
