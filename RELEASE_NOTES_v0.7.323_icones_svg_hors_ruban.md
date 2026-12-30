# v0.7.323 — Icônes SVG hors ruban

- Éditeur de dessin : outils (sélection, crayon, ligne, flèche, rectangle, ellipse, polygone, ligne brisée, texte, repère),
  annuler/rétablir, zooms, boutons « Ajouter une courbe / un point » et suppressions → icônes SVG.
- Panneau Calques : icône du composant, œil (afficher/masquer), cadenas (verrouiller) → SVG.
- Liste des interfaces : icône par type (page / modale / tiroir), renommer, dupliquer, supprimer → SVG.
- Panneaux voisins (mêmes boutons) : Modules (CetteApplication, fonction, réglages, renommer, supprimer, alerte d'erreur),
  Explorateur (actualiser), Bibliothèque (Tout développer / Tout réduire), chevrons et boutons + des en-têtes de palettes.
- ribbon-icons.ts : +17 icônes (polygon, polyline, pin, zoomIn/Out, eye/eyeOff, close, chevronDown, settings, modal, drawer, page, warning, minus).
- Non modifié : menu Fichier (backstage), sélecteurs <select> (une option ne peut pas contenir de SVG).

Fichiers : studio/src/main.ts, drawing-editor.ts, ribbon-icons.ts, style.css
