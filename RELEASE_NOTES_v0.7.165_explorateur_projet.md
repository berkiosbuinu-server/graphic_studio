# BERKIOS GRAPHIC v0.7.165 — Explorateur de projet

## Ajouts
- Ajout d'une palette Explorateur de projet dans la barre latérale du Studio.
- Affichage d'une arborescence logique : `manifest.json`, `project.berkios.json`, `assets/`, `modules/`, `data/` et `libraries/`.
- Génération des métadonnées du manifeste, du schéma des données, de la description des formulaires et de la liste des bibliothèques depuis le projet courant.
- Consultation en lecture seule et export individuel des fichiers virtuels affichés dans l'explorateur.
- Actualisation de l'arborescence et ouverture/fermeture des dossiers.

## Limites connues
- Cette version affiche une arborescence logique dérivée du projet ; elle ne crée pas encore un dossier physique `.berkios/` sur le disque.
- L'édition directe des fichiers depuis l'explorateur et la création d'un paquet multi-fichiers restent des étapes ultérieures.
- Les projets `.berkios.json` existants restent pris en charge par le mécanisme d'import actuel.
