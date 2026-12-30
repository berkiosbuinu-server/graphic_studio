# BERKIOS GRAPHIC v0.7.29 — Dates, couleurs et plages

## DateRangePicker
- Libellés explicites pour date de début et date de fin.
- Affichage de la plage sélectionnée et synchronisation de la valeur composite.
- Dates obligatoires lorsque le champ est configuré comme requis.
- Blocage des plages inversées et contraintes natives `min` / `max`.

## ColorPicker
- Contrôle couleur natif et champ hexadécimal synchronisés.
- Validation stricte du format `#RRGGBB` et message accessible.
- Conservation de la valeur normalisée dans l’état du formulaire.

## RangeSlider
- Conservation de la cohérence minimum / maximum et synchronisation de la valeur composite.

## Statut de validation
Ces changements sont couverts par des tests de régression automatisés. Les composants restent en aperçu tant que des essais interactifs de bout en bout dans une application générée n’ont pas été effectués sur navigateur, Windows et Android.
