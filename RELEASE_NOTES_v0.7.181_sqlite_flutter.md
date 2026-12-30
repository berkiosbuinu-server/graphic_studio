# BERKIOS GRAPHIC v0.7.181 — SQLite natif dans le runtime Flutter

## Changements
- `BerkiosDataCommandRuntime` reçoit maintenant un adaptateur SQLite natif.
- L'adaptateur réutilise la base SQLite de l'application générée (`berkios_<nom>.db`).
- Commandes connectées : `sql-lire`, `sql-inserer`, `sql-mettre-a-jour`, `sql-supprimer`, `sql-executer`, `sql-requete-parametree` et `sql-transaction`.
- Les valeurs SQL sont paramétrées; les noms de tables/colonnes des opérations CRUD sont validés.
- Les suppressions sans condition sont refusées.

## Vérification et limites
- Tests de contrat à ajouter/exécuter sur le générateur.
- La compilation Flutter et les tests de bout en bout Windows/Android doivent être exécutés avec Flutter installé et les dépendances résolues. Ils ne sont pas déclarés réussis par les tests Node.
- `sql-executer` et `sql-requete-parametree` acceptent du SQL fourni par l'application : les permissions de commande doivent rester appliquées avant l'appel.
