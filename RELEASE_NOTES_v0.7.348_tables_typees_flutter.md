# v0.7.348 — Vraies tables dans l'application exportée, CHECK et listes de valeurs

## Application Flutter exportée
- Les modèles « sqlite » deviennent de **vraies tables typées** (colonnes INTEGER / REAL / TEXT…, `UNIQUE`, `CHECK`, `FOREIGN KEY … ON UPDATE/DELETE`, index), avec le même DDL que le desktop, le Bridge et ApiBerkios (`data-core`).
- **Migrations additives au démarrage** : tables créées, colonnes ajoutées, index créés ; rien n'est jamais supprimé. Les CHECK et clés étrangères impossibles à ajouter à une table existante (limite SQLite) sont signalés.
- **Reprise unique** des données de l'ancienne table générique `berkios_records` dans les tables typées ; la source est conservée.
- Messages d'erreur en français pour CHECK, doublon, intégrité référentielle et champ obligatoire. `PRAGMA foreign_keys = ON`.

## Concepteur de base
- Onglet **Contraintes** (ex « Liste de choix ») : liste de valeurs pour tout type texte ou numérique, minimum / maximum, expression CHECK. Expression vérifiée à la saisie.

## data-core
- `checks.cjs` : traduction sûre des expressions CHECK (liste blanche de jetons), CHECK nommés `ck_<table>_<colonne>`, migration d'une colonne ajoutée avec son CHECK.
- `ddl-golden.json` mis à jour : une liste de choix produit désormais un `CHECK … IN (…)`.

## Limites
- Le Dart généré n'a pas été compilé ni exécuté ici (pas de Flutter dans l'environnement) : il est vérifié par structure, par rejeu du schéma sous SQLite et par comparaison avec data-core.
- Renommer un champ reste vu comme « nouvelle colonne + colonne orpheline ».
- Dans l'application exportée, un bloc `transaction … fin-transaction` et les enregistrements des modèles partagent la même connexion.
