# BERKIOS GRAPHIC v0.7.33 — Sources de données et types de champs

## Améliorations
- Ajout des types de champ TEXT, INTEGER, DECIMAL, CURRENCY, DATE, TIME, DATETIME, BOOLEAN, PERCENTAGE, FORMULA, HYPERLINK, EMAIL, PHONE, IMAGE, FILE, DROPDOWN, AUTONUMBER et JSON.
- Les libellés des types sont bilingues français/anglais dans le sélecteur afin de mieux accompagner les projets multilingues.
- Configuration de la devise (CDF, USD, EUR), de la formule (métadonnée de calcul) et des options d’une liste déroulante.
- Validation de base pour les entiers, décimaux, pourcentages, e-mails, téléphones, dates, heures, liens HTTP(S), JSON et valeurs de liste déroulante lors de l’enregistrement du formulaire.
- Les anciens types `string`, `number`, `boolean` et `date` restent acceptés pour préserver les projets existants.
- Ajout de la duplication, de l’importation JSON et de l’exportation JSON des configurations de sources de données.
- Les erreurs d’enregistrement local sont maintenant signalées au lieu d’être silencieusement ignorées.

## Limites à connaître
- SQLite, SQL, PostgreSQL et NoSQL restent des types de configuration, pas des connecteurs distants actifs dans cette version.
- Les champs FORMULA et AUTONUMBER sont configurables dans le schéma, mais leur calcul automatique n’est pas encore implémenté.
- IMAGE et FILE sont des types de métadonnées; l’upload et la gestion de pièces jointes nécessitent encore une implémentation dédiée.
- La configuration des sources est conservée localement dans le navigateur; les secrets ne doivent pas être stockés dans les fichiers exportés.
- La compilation TypeScript n’a pas pu être exécutée dans cet environnement : les dépendances npm du projet ne sont pas toutes disponibles hors ligne.
