# v0.7.337 — Séparation « Modèles » / « Centre de contrôle » (onglet Sources de données)

- **Modèles** (ancien « Modèles et API ») : ouvre uniquement la fenêtre *Modèles* — dossier de la base locale,
  création/édition des modèles, champs, persistance, relations. Plus aucune configuration d’API.
- **Centre de contrôle** : ouvre la fenêtre *Centre de contrôle* — connexions API (REST, GraphQL, JSON-RPC, SOAP, SQL/NoSQL
  préparatoires), authentification, export/import, test, et bibliothèques externes Python. Plus aucun modèle.
- L’enregistrement d’un modèle rouvre la fenêtre Modèles (et non plus la fenêtre des sources).
- Fichiers : `studio/src/main.ts` (`showModelManager` ajouté, `showDataSourceManager` allégé), `studio/tests/account.test.ts`.
- Tests : account / api-connection-ui / data-model-editor : aucun nouvel échec (1 échec préexistant, identique avant modification).
