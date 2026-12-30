# data-core — la couche de données BERKIOS

Bibliothèque unique (Node ≥ 22.5, aucune dépendance npm) qui décide **où** sont les bases, **comment** les modèles deviennent des tables et **comment** on lit/écrit. Elle est partagée par le Studio desktop (Electron), le Bridge et ApiBerkios : un seul schéma, une seule validation, une seule migration.

## Principe : base → tables

| Concept Studio | Côté SQLite |
|---|---|
| Un **projet** | une **base** : `<nom-du-projet>.sqlite` (ex. `gestion-de-stock.sqlite`) |
| Un **modèle de données** | une **table typée** (`Clients` → `clients`) |
| Un **champ** | une **colonne** (`Prénom` → `prenom`, `CURRENCY` → `REAL`, `BOOLEAN` → `INTEGER`…) |
| Une **relation** avec intégrité | une **clé étrangère** SQL (`ON UPDATE/DELETE CASCADE` ou `RESTRICT`) |
| Clé primaire / NuméroAuto | index `UNIQUE` |

Colonnes techniques sur chaque table : `_id` (UUID), `_created_at`, `_updated_at`. L'enregistrement renvoyé au Studio garde la forme `{ id, values, updatedAt }`.

## Où sont les fichiers ?

1. **Par défaut : le dossier de données de l'application** (`%APPDATA%\BERKIOS GRAPHIC Studio\data` sous Windows).
2. **Desktop : l'utilisateur peut choisir son dossier** (Studio → *Sources de données* → *Base de données* → *Changer le dossier…*). Le choix est mémorisé dans `berkios-data-config.json`. Les bases existantes sont **copiées** (jamais déplacées ni écrasées).
3. Si le dossier choisi disparaît ou n'est pas inscriptible : retour automatique au dossier par défaut, avec un avertissement.

## Contraintes CHECK (liste de valeurs, bornes, expression)

Un champ peut porter trois contraintes, créées en base sous forme de `CONSTRAINT "ck_<table>_<colonne>" CHECK (…)` :

| Propriété du champ | Contrainte SQL |
|---|---|
| `options` (liste de valeurs, tout type texte ou numérique) | `"col" IN ('a', 'b')` |
| `minValue` / `maxValue` (types numériques) | `"col" >= min AND "col" <= max` |
| `check` (expression) | l'expression **traduite** : champs du modèle, nombres, textes `'…'`, `= <> != < > <= >=`, `+ - * /`, `AND/OR/NOT` (ou `ET/OU/NON`), `IN`, `LIKE`, `BETWEEN`, `IS NULL`, `length/lower/upper/abs/trim` |

L'expression n'est jamais copiée telle quelle : elle est découpée en jetons, chaque mot doit être un champ du modèle ou un mot autorisé, sinon la contrainte est ignorée avec un avertissement (`checks.cjs`). Une valeur vide (NULL) est toujours acceptée. Le Studio (`studio/src/model/field-check.ts`, comparé à `checks.cjs` par un test) refuse la même expression dès la saisie dans le Concepteur de base.

SQLite ne sait pas ajouter un CHECK à une colonne **existante** : la migration le signale (comme les clés étrangères) et la validation applicative reste active. Une colonne **ajoutée** reçoit son CHECK.

## Application exportée (Flutter / Dart)

Le générateur (`bridge/dart-schema.mjs`) calcule le plan avec ce même module et embarque dans l'application les instructions SQL prêtes (`config.dataSchema` : `CREATE TABLE`, `ALTER TABLE … ADD COLUMN`, index). Au démarrage, l'application Dart crée les tables manquantes, ajoute les colonnes manquantes et reprend une seule fois les anciennes lignes de `berkios_records` (la source n'est jamais modifiée). Le CRUD (`_createRecord`, `_readRecords`, `_updateRecord`, `_deleteRecord`) lit et écrit les vraies tables ; les erreurs CHECK / UNIQUE / clé étrangère / NOT NULL sont traduites en messages français. `bridge/tests/dart-typed-tables.test.mjs` vérifie que la base créée par l'application est identique (`sqlite_master`) à celle du desktop.

## Migrations (additives uniquement)

`syncSchema()` crée les tables manquantes, ajoute les colonnes manquantes, renomme une table si le modèle est renommé (suivi par identifiant de modèle). **Il ne supprime jamais** une table ni une colonne : une colonne retirée du modèle est signalée (`orphanColumns`) mais ses données restent. Les anciennes données de la table générique `berkios_records` (≤ v0.8.0) sont reprises une seule fois, y compris depuis l'ancienne base partagée `berkios-local.sqlite`, sans rien supprimer.

### Migrations : reconstruction de table et renommage

- **CHECK / clé étrangère sur une table existante** : data-core applique la procédure SQLite officielle (clés étrangères coupées, `CREATE TABLE …__rebuild`, copie, `DROP`, `RENAME`, `foreign_key_check`) dans un point de sauvegarde. Les colonnes orphelines sont conservées. Si une ligne viole la nouvelle contrainte, la reconstruction est annulée, les données restent intactes et un avertissement l'indique (`report.rebuilt` liste les tables reconstruites).
- **Renommage d'un champ** : la propriété `renamedFrom: ["AncienNom"]` du champ fait reprendre l'ancienne colonne (`report.renamedColumns`) ; le Concepteur de base la renseigne automatiquement. Sans elle, l'ancienne colonne reste orpheline (rien n'est perdu).
- Même logique dans l'application Flutter exportée (`_ensureSchema` / `_rebuildTable`). Limite : une clé étrangère *retirée* d'une relation n'est détectée que côté data-core (via l'empreinte des relations).

## Sécurité

Le SQL n'est jamais fourni par l'appelant : identifiants issus du plan de schéma, valeurs liées, filtres/tris/opérateurs en liste blanche. La validation (obligatoire, e-mail, liste de valeurs…) reprend celle du Studio : **un serveur ne fait jamais confiance au client**.

## Contrat de conformité

`conformance/ddl-golden.json` fige le DDL SQLite et PostgreSQL d'un projet de référence. Toute autre implémentation (Rust/Tauri, Dart) doit le reproduire à l'identique. `npm test` : 23 tests.
