# BERKIOS Excel Cloud Engine — Phase 2

Cette phase ajoute la préparation du schéma PostgreSQL, le dépôt de données versionné et les routes CRUD à brancher au serveur applicatif.

## Générer un plan

```bash
cd excel_engine
npm run cloud:analyze -- ./classeur.xlsx --out ./classeur.cloud-analysis.json
npm run cloud:plan -- ./classeur.cloud-analysis.json --tenant entreprise-001 --out ./classeur.cloud-plan.json --sql-out ./schema.sql
```

Le plan est relisible et ne contacte pas PostgreSQL. Un identifiant d’entreprise (`--tenant`) ou un schéma explicitement validé (`--schema`) est obligatoire : aucun schéma partagé par défaut n’est créé. Un mapping facultatif peut être fourni avec `--mapping mapping.json` :

```json
{
  "sheet_1_eleves": {
    "table": "eleves",
    "primaryKeyField": "matricule",
    "fields": {
      "nom_complet": { "name": "nom", "type": "TEXT", "nullable": false }
    }
  }
}
```

## Provisionnement PostgreSQL

`provisionCloudSchema(pool, plan)` accepte un pool compatible avec `pg` injecté par l'application hôte. Le paquet `pg` n'est pas ajouté comme dépendance obligatoire à Excel Engine. Le provisionnement est transactionnel et annule les DDL en cas d'erreur.

Chaque entreprise reçoit un schéma PostgreSQL déterministe dérivé de son identifiant et d'un suffixe SHA-256. Le serveur doit néanmoins imposer des rôles PostgreSQL à privilèges minimaux, ne jamais laisser le client choisir librement son schéma et vérifier l'appartenance de l'utilisateur à l'entreprise avant de créer le dépôt.

## Dépôt et concurrence

`createCloudRepository(pool, plan)` expose `list`, `get`, `insert`, `update` et `delete`. Les écritures `update` et `delete` exigent `_berkios_version` et utilisent une mise à jour conditionnelle atomique. Un enregistrement modifié depuis la dernière lecture retourne `CONFLICT` au lieu d'écraser le travail concurrent.

## API CRUD

`registerCloudApiRoutes(router, options)` enregistre cinq routes Express-compatibles sous `/v1/excel-cloud/:sourceId/records`. L'intégration exige explicitement les middlewares `authenticate`, `authorize` et une fonction `repositoryForRequest` qui résout le tenant depuis l'identité authentifiée — jamais depuis un paramètre client non vérifié.

## Limites de cette phase

- Le vrai serveur PostgreSQL n'a pas été provisionné dans cette exécution ; les tests utilisent un pool simulé.
- Les lignes Excel ne sont pas encore importées dans PostgreSQL : la phase suivante doit ajouter un import initial contrôlé, avec rapport de validation et reprise.
- La création des comptes, rôles d'entreprise, politiques RLS, sauvegardes et WebSocket reste à intégrer au service de déploiement.
- Les formules restent des formules Excel ; ce module ne les recalcule pas côté serveur.
