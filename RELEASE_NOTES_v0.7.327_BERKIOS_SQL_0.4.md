# BERKIOS GRAPHIC STUDIO 0.7.327 — BERKIOS SQL 0.4

## BERKIOS SQL 0.4
- CRUD : INSERT multi-lignes, SELECT avec WHERE/AND/OR/LIMIT/OFFSET, UPDATE et DELETE.
- Garde-fou : UPDATE et DELETE exigent WHERE.
- Relations : clés étrangères et ON DELETE CASCADE/RESTRICT.
- Transactions PostgreSQL : BEGIN/COMMIT/ROLLBACK sur une seule connexion, rollback en cas d'erreur.
- Rôles et permissions : CREATE/DROP ROLE, GRANT/REVOKE SELECT/INSERT/UPDATE/DELETE/ALL.
- Migrations versionnées : checksum SHA-256, verrou consultatif, table d'historique, exécution transactionnelle.
- Génération de modèles JSON et interfaces TypeScript.
- CLI : exécution de scripts, application d'une migration et génération de modèles.
- Atelier du Studio : exemples CRUD, relations et transactions ; export de `berkios-models.json` et `berkios-models.ts`.

## Limites
- Les jointures, agrégats, vues, procédures et triggers ne sont pas encore pris en charge.
- La synchronisation automatique des modèles générés avec les composants visuels du Studio reste à intégrer.
- Le Studio compile localement ; l'exécution PostgreSQL doit rester côté backend/Node.js.


## Vérifications
- 24 tests automatisés BERKIOS SQL réussis.
- Vérification TypeScript du Studio (`tsc --noEmit`) réussie.
- Vérification syntaxique de tous les modules `.mjs` réussie.
- Test CLI de génération des fichiers de modèles réussi.
- Aucun test de connexion à un vrai serveur PostgreSQL n'a été exécuté dans cet environnement.
