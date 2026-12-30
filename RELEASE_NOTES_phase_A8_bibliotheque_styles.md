# Phase A8 — Bibliothèque de styles réutilisables

## Nouveautés
- Ajout d'une bibliothèque de styles nommés au niveau du projet.
- Enregistrement du style local et de son effet de survol à partir du composant sélectionné.
- Application d'un style enregistré à un autre composant sans modifier son contenu, sa géométrie, ses actions ni ses événements.
- Renommage et suppression des styles enregistrés avec les dialogues intégrés du Studio.
- Affichage d'un aperçu miniature de chaque style et de son nom dans l'inspecteur.
- Conservation de la bibliothèque lors de la sérialisation et du chargement du projet.
- Limitation du nombre d'entrées et validation des valeurs importées pour éviter les propriétés de style invalides.
- Compatibilité avec les projets précédents : la bibliothèque reste facultative.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 911 tests réussis.
- Build Vite complet : non confirmé dans cet environnement, où Vite n'est pas installé localement.
