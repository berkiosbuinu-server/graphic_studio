# BERKIOS GRAPHIC v0.7.275 — Excel Cloud Engine, phase 3 (importation initiale)

## Ajouts

- `excel_engine/src/cloud/importer.mjs` : importation des lignes Excel vers PostgreSQL — lecture et validation en mémoire, écriture par lots transactionnels, reprise, correspondance ligne Excel ↔ enregistrement, rapport JSON + Markdown.
- Détection des doublons (clé identique / conflictuelle / quasi identique), des données invalides (types, obligatoires, cellules en erreur) et des références orphelines propagées en cascade ; clés étrangères PostgreSQL posées après import.
- Tables de suivi dans chaque schéma d'entreprise : `_berkios_import_runs`, `_berkios_import_progress`, `_berkios_row_map`, `_berkios_import_issues`.
- CLI `npm run cloud:import` (`--dry-run` pour valider sans écrire). Documentation : `excel_engine/CLOUD_ENGINE_PHASE3.md`.
- `quoteIdentifier` exporté par `cloud-engine.mjs` (même liste blanche d'identifiants).

## Vérifications

- **Base PostgreSQL 16.15 réelle** (pas un pool simulé) : 15 tests d’importation sur 15 (9 d’entre eux écrivent en base), dont : identifiants préservés, clés étrangères réellement appliquées par PostgreSQL, correspondance Excel↔PG, interruption propre puis reprise (résultat identique à un import sans interruption), **arrêt brutal `kill -9` en plein import puis reprise**, clé déjà présente jamais écrasée, verrou contre deux imports simultanés, idempotence.
- Contrôle de mutation : en désactivant volontairement la reprise, 3 tests échouent comme attendu.
- Performance indicative : 100 000 lignes en 3,2 s (1 table, base locale).
- Suite Cloud complète : 25/25. Suite Excel Engine : 407/415 ; les 8 échecs sont ceux déjà connus (6 fichiers bloqués par la dépendance `cfb` absente, COUNTIF et VLOOKUP).

## Limites de vérification (à connaître)

- Les tests parlent à PostgreSQL via un **client de protocole minimal écrit pour les tests** (`tests/cloud/helpers/mini-pg.mjs`) : le paquet `pg` n'était pas installable hors-ligne. Le comportement avec le vrai `pg.Pool` (typage des paramètres, parsing des types) reste à valider une fois `pg` installé.
- La lecture d'un **vrai fichier .xlsx** n'a pas été exécutée : la dépendance `xlsx` était absente. Les tests utilisent des classeurs en mémoire au format de cellules SheetJS (mêmes `{t, v, w, f}` que l'analyseur existant). À valider sur de vrais classeurs après `npm install`.
- Aucun test multi-utilisateurs, ni sur trois ordinateurs : cette phase ne concerne que l'importation initiale.
