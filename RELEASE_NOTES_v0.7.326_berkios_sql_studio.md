# BERKIOS GRAPHIC STUDIO 0.7.326 — Atelier BERKIOS SQL

## Ajouts
- Nouvel onglet de ruban **Base de données**.
- Atelier BERKIOS SQL plein écran intégré au Studio.
- Éditeur de scripts `.bsql`, commandes prédéfinies, import et export.
- Enregistrement local du script dans le navigateur.
- Vérification et compilation via le parseur BERKIOS SQL du dossier `berkios_sql/`.
- Affichage du SQL PostgreSQL généré et des commandes reconnues.
- Raccourcis Ctrl+S et Ctrl+Entrée.
- Commentaires `--` et `/* ... */` pris en charge par le lexer.

## Limites explicites
- L'atelier compile localement mais n'exécute pas encore les scripts sur PostgreSQL.
- L'exécution réelle nécessite un service backend sécurisé, afin de ne pas exposer les identifiants PostgreSQL dans le navigateur.
- Le langage actuel couvre les opérations de schéma déjà implémentées dans `berkios_sql` ; les opérations CRUD, les relations avancées, les migrations et les connecteurs multi-environnements restent à développer.
