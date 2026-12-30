# BERKIOS GRAPHIC v0.7.4 — Validation des formulaires

## Améliorations

- Validation dédiée des champs e-mail, URL et téléphone dans l'aperçu du Studio.
- Les URL doivent commencer par `http://` ou `https://`.
- Les numéros de téléphone acceptent les chiffres, espaces, parenthèses, points, tirets et le préfixe `+`.
- Les champs numériques sont vérifiés même si aucune borne min/max n'est configurée.
- Les messages d'erreur personnalisés configurés dans l'inspecteur restent prioritaires.

## Vérifications

Le code a été modifié dans le Studio. Exécuter `npm test` puis `npm run build` depuis `studio/` dans un environnement avec les dépendances installées pour valider la livraison complète.
