# BERKIOS GRAPHIC v0.8.0 — CRUD des données métier

## Ajouts
- Table SQLite locale `berkios_records`, indexée par modèle et date de mise à jour.
- API desktop sécurisée pour créer, lister, modifier et supprimer des enregistrements métier.
- Requêtes SQL préparées ; aucun SQL transmis depuis le renderer.
- Validation des identifiants et objets JSON, limite de 2 Mio par enregistrement.
- Identifiants UUID générés côté processus principal.
- API typée déclarée dans le Studio et exposition via preload uniquement.

## Limites
- Cette API CRUD desktop constitue une couche de persistance locale. La validation par les champs du modèle et l’interface visuelle de gestion des modèles restent à connecter dans une prochaine étape.
- Le build complet TypeScript/Vite et un essai interactif sous Windows doivent être exécutés dans un environnement avec les dépendances installées.
