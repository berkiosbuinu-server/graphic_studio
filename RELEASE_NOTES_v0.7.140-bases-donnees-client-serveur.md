# v0.7.140 — Bases de données nommées, tables typées, emplacement configurable, fondations client/serveur

## Bases et tables (desktop Electron)
- Nouvelle bibliothèque `data-core/` : une **base SQLite par projet**, une **table typée par modèle** (colonnes typées, clés uniques, clés étrangères issues des relations avec intégrité).
- Emplacement : **APPDATA de l'application par défaut** ; l'utilisateur peut choisir un autre dossier (Sources de données → Base de données). Copie sans écrasement, retour automatique au dossier par défaut si le dossier choisi est inutilisable.
- Migrations additives (création de tables, ajout de colonnes, renommage de table) ; **aucune suppression de données**. Reprise unique des anciennes données `berkios_records`, y compris depuis l'ancienne base partagée `berkios-local.sqlite`.
- `main.cjs` ne contient plus de SQL : tout passe par `data-core`. Nouveaux appels `dbInfo`, `dbSyncSchema`, `dbCreate`, `dbChooseDirectory`, `dbResetDirectory`. Le Studio synchronise le schéma automatiquement avant tout accès aux données.

## Client/serveur (`client-serveur/`)
- `orm/` (fournisseurs local et distant, mêmes résultats), `api-berkios/` (génération du backend + runtime REST), `berkios-server/` (hébergement Docker isolé). Voir `client-serveur/README.md`, dont la liste de ce qui n'est **pas** encore fait.

## Changements de comportement à connaître
- Le CRUD desktop refuse désormais les **champs inconnus du modèle** (avant : acceptés dans le JSON générique).
- Les champs JSON sont renvoyés sous forme de texte ; les booléens restent des booléens.
- Un projet ne partage plus la base globale : ses données sont dans `<nom-du-projet>.sqlite`. Renommer le projet crée une nouvelle base (les données de l'ancienne ne sont pas déplacées).
- La coque **Tauri** n'est pas migrée (table générique, pas de choix de dossier) ; le Studio reste compatible avec elle.

## Tests
data-core 19 · desktop 25 (dont intégration IPC avec Electron simulé) · client-serveur 15 · Studio 843.
