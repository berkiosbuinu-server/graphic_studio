# BERKIOS GRAPHIC v0.7.9 — Persistance SQLite locale

## Changements
- Les actions « Enregistrer les données localement » et « Restaurer les données enregistrées » utilisent SQLite dans l’application Electron.
- La base `berkios-local.sqlite` est conservée dans le dossier de données utilisateur d’Electron, séparée du projet et de l’interface.
- La table `form_state` conserve les données de formulaire sérialisées, avec clé de portée projet/interface et horodatage de mise à jour.
- Le navigateur conserve le mécanisme `localStorage` comme solution de repli.
- La limite par enregistrement est de 2 Mio ; les opérations SQLite sont exposées au Studio par le preload uniquement.

## Limites connues
- Cette étape fournit une persistance SQLite pour l’état des formulaires. Elle ne constitue pas encore un moteur CRUD relationnel complet pour les modèles `DataModel` : création automatique de colonnes, relations, migrations et opérations par enregistrement restent à implémenter.
- `node:sqlite` est une API Node marquée expérimentale dans certaines versions de Node/Electron ; vérifier le runtime de la version Electron empaquetée.
- Le build complet TypeScript/Vite et un test manuel de l’application Windows doivent être effectués dans l’environnement de livraison.
