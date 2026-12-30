# BERKIOS GRAPHIC v0.7.224 — Titre dans la barre de fenêtre

- Suppression du bandeau intérieur qui affichait le nom de l’application et sa version dans l’aperçu standard.
- Le titre et la version de l’application sont désormais affichés dans le titre de l’onglet navigateur et dans la barre de titre native Rust.
- Le terrain de rendu conserve le même contenu sur Web et Desktop. Le playground interactif conserve son bandeau de contrôle.

Aucune recompilation Rust n’est nécessaire pour ce changement d’affichage : il porte sur le client d’aperçu et les arguments transmis par le lanceur JavaScript. Le test graphique reste à confirmer dans le navigateur et dans la fenêtre native.
