# BERKIOS GRAPHIC v0.7.18 — Liaison formulaire → modèle → tableau

## Ajouts
- Le bouton configuré avec l’action « Valider le formulaire et enregistrer » collecte les contrôles liés à un modèle métier et crée un enregistrement.
- Dans l’application desktop, les enregistrements passent par l’API SQLite du processus principal Electron ; dans le navigateur et l’aperçu web, ils sont conservés dans `localStorage`, isolés par projet et modèle.
- Validation des champs obligatoires et conversion des champs `number` et `boolean` selon le schéma du modèle.
- Les tableaux liés affichent les enregistrements du modèle, sont actualisés après l’enregistrement et rechargent leurs données au démarrage.
- Un tableau lié vide affiche un état vide explicite au lieu de lignes de démonstration trompeuses.

## Vérifications
- `npm run typecheck` : doit être exécuté dans `studio`.
- `npm test` : tests de régression pour la liaison formulaire/modèle/tableau.
- Le build Vite et l’essai interactif Electron/Windows restent à confirmer dans un environnement où les dépendances de build sont installées.

## Limites connues
- L’interface CRUD dédiée pour consulter, modifier et supprimer chaque enregistrement n’est pas encore ajoutée au Studio ; l’étape livrée couvre création, lecture et affichage dans les tableaux.
- La suppression/modification de lignes depuis le tableau et les formulaires d’édition seront une étape suivante.
