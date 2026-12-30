# BERKIOS GRAPHIC STUDIO 0.7.330 — BERKIOS SQL 0.6.0

## Moteur de données centralisé
- Bridge authentifié : routes de synchronisation de schéma et CRUD.
- Adaptateur SQLite natif, fichier isolé par compte/projet.
- Adaptateur PostgreSQL via pilote `pg`, secrets conservés dans l'environnement serveur.
- Génération de tables à partir du concepteur graphique.
- Formulaires CRUD du concepteur connectés au Bridge : création, lecture, modification et suppression.
- Paramètres SQL validés et valeurs paramétrées ; aucun SQL libre transmis depuis le navigateur.
- Contrôle des identifiants, types, relations et conditions de modification/suppression.
- Préservation des tables existantes : pas de suppression ni d'altération destructive automatique.

## Sécurité et limites
- Les routes de données exigent le jeton local du Bridge et suivent le contrôle de session du compte BERKIOS lorsque celui-ci est activé.
- Isolation par espace de compte et projet.
- Les rôles affichés dans le concepteur ne sont pas encore des permissions serveur.
- La synchronisation entre machines et le partage de projet nécessitent une API centrale de compte/projets.
- PostgreSQL réel doit être configuré et testé sur le serveur cible ; SQLite requiert Node.js 22.18+ avec `node:sqlite`.
- Les migrations destructives ou les changements de colonnes existantes ne sont pas automatiques.
