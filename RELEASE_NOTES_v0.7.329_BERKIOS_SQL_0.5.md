# BERKIOS GRAPHIC STUDIO 0.7.329 — BERKIOS SQL 0.5

## Database Designer
- Concepteur graphique intégré à l'atelier BERKIOS SQL.
- Création de tables et gestion des colonnes/types/contraintes.
- Relations entre tables par glisser-déposer de la poignée source vers la table cible.
- Synchronisation du schéma graphique vers le code BERKIOS SQL.
- Génération des opérations CRUD en langage français.
- Export du contrat JSON de liaison modèle/colonne/composant visuel.
- Projets multiples conservés localement avec métadonnées utilisateur et rôle.
- Profils de connexion PostgreSQL et SQLite (configuration de cible, sans exécution directe).

## Limites explicites
- Les profils de connexion ne se connectent pas encore aux serveurs : un service backend sécurisé est requis.
- Les rôles affichés sont des métadonnées locales et ne remplacent pas les autorisations serveur.
- Les liaisons visuelles sont exportées sous forme de contrat JSON ; le branchement automatique des composants du Studio au moteur de données reste à développer.
- La synchronisation entre appareils / utilisateurs nécessite une API et un stockage centralisés.
