# BERKIOS GRAPHIC v0.7.25 — Cycle de données

## Objectif
Renforcer les contrôles de régression autour du cycle création → tableau → modification → suppression et de la persistance après fermeture/redémarrage.

## Contrôles ajoutés
- Le fichier SQLite est situé dans le profil utilisateur de l’application desktop et le schéma est créé à l’ouverture de la base.
- Les quatre opérations CRUD passent par IPC et des requêtes SQL préparées.
- Les tableaux liés sont actualisés après les opérations métier.
- Le stockage navigateur reste un mécanisme distinct de SQLite.

## Validation et limites
Les tests automatisés de contrat ne prouvent pas à eux seuls la conservation effective des données après redémarrage d’une application compilée. Pour certifier cette partie, il faut exécuter l’application desktop, créer/modifier/supprimer un enregistrement, fermer complètement BERKIOS GRAPHIC, le relancer et vérifier le résultat. Le même cycle doit être testé séparément dans chaque navigateur et WebView ciblé.
