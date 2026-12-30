# BERKIOS SQL 0.1.0 — gestion multilingue PostgreSQL

Ajout du module autonome `berkios_sql/` au Studio BERKIOS GRAPHIC.

- Nouveau DSL SQL multilingue : français, anglais, espagnol et swahili.
- Syntaxe française demandée : `CREER "ecole_db" COMME BASEDEDONNEES;`.
- Parseur, compilateur vers SQL PostgreSQL et exécuteur Node.js via le pilote `pg`.
- CLI pour exécuter les fichiers `.bsql`.
- Validation stricte des identifiants pour empêcher l'injection dans les noms de bases.
- Tests du parseur et de la compilation : 6 tests réussis.

Cette première version couvre la création et la suppression de bases PostgreSQL. Les tables, colonnes, relations, index, requêtes et migrations sont prévus dans les étapes suivantes.
