# BERKIOS GRAPHIC v0.5.49

## Lot 1 — contrôles natifs
- Ajout des types de widget `switch`, `dropdown`, `select` et `slider` au schéma Studio, avec migration compatible des projets existants.
- Les entrées du catalogue `input.switch`, `input.dropdown` et `input.slider` créent désormais le type natif correspondant.
- L’inspecteur permet de configurer les options (une par ligne) et la plage min/max/pas du curseur.
- L’aperçu Studio représente ces contrôles comme des contrôles HTML natifs ; le générateur Flutter possède déjà les rendus `SwitchListTile`, `DropdownButtonFormField` et `Slider`.
- Ajout de tests de contrat pour les types natifs et leurs propriétés.

## Limites
- Les graphiques spécialisés, KPI, filtres de recherche de données et liaison de tableaux à une source structurée restent à développer.
- Le compilateur BERKIOS CODE n’est pas encore relié automatiquement à `/api/compile` ni aux événements des composants.
