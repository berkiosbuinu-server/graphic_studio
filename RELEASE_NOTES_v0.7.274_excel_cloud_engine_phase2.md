# BERKIOS GRAPHIC v0.7.274 — Excel Cloud Engine, phase 2

## Ajouts

- Génération d'un plan PostgreSQL relisible depuis le rapport d'analyse Excel : schémas par entreprise, tables, colonnes typées, clés primaires et index.
- Mapping manuel des tables, champs, types et clés primaires avant publication.
- Provisionnement PostgreSQL transactionnel via un pool compatible `pg` injecté par le serveur hôte ; aucune dépendance PostgreSQL n'est imposée à l'installation d'Excel Engine.
- Dépôt de données CRUD avec pagination, filtres paramétrés et contrôle optimiste `_berkios_version` pour empêcher l'écrasement silencieux des modifications concurrentes.
- Routes HTTP Express-compatibles pour les opérations CRUD, exigeant les middlewares d'authentification et d'autorisation du serveur hôte.
- Erreurs internes masquées côté HTTP ; conflits de version exposés en HTTP 409.

## Vérifications

- 10 tests Cloud Engine réussis sur 10 : analyse, plan SQL, validation des identifiants, provisionnement transactionnel et rollback, CRUD simulé, concurrence optimiste et routes sécurisées.
- Syntaxe Node.js vérifiée pour les modules Cloud Engine ; génération CLI d'un plan JSON et d'un fichier SQL vérifiée.
- Suite ciblée Cloud Engine : 10/10 réussis.
- Suite complète Excel Engine : 390/400 réussis dans cet environnement. Les 10 échecs hors périmètre comprennent 6 tests bloqués par la dépendance `cfb` absente, 1 test qui importe directement un fichier TypeScript non pris en charge par ce runtime Node, et 3 tests du moteur de formules (CHAR/TRIM, COUNTIF, VLOOKUP) à investiguer. L'environnement utilise Node 22.16.0 alors que le projet déclare Node >=22.18.
- Aucun serveur PostgreSQL réel n'a été contacté ; le provisionnement a été vérifié avec un pool simulé.

## Limites explicites

- Cette phase ne copie pas encore les lignes Excel vers PostgreSQL.
- Les comptes, rôles d'entreprise, politiques RLS, sauvegardes, WebSocket et le complément Excel Sync ne sont pas encore intégrés.
- Le serveur hôte doit résoudre le tenant depuis l'identité authentifiée ; le client ne doit jamais choisir son schéma PostgreSQL.
