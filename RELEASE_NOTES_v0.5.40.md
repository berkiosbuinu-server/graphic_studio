# BERKIOS GRAPHIC v0.5.40 — Modèles et liaisons typés

## Changements

- Validation côté Bridge des modèles de données et des références de liaison avant de générer le projet Flutter.
- Refus des identifiants de modèles/champs dupliqués, des types inconnus et des liaisons vers un champ inexistant.
- Synchronisation des composants partageant la même liaison, pour les champs de texte, cases à cocher et libellés.
- Conversion des valeurs vers les types déclarés du modèle (`string`, `number`, `boolean`, `date`).
- Validation des champs obligatoires et conversion typée lors des créations et mises à jour SQLite.
- Tests Bridge : 17/17 réussis.

## Vérification et limites

`node --check bridge/generator.mjs`, les 17 tests du Bridge et `scripts/check-consistency.mjs` sont exécutés dans l’environnement de développement. La compilation Flutter native (Windows/Android) n’est pas déclarée validée, car le SDK Flutter n’est pas disponible ici.
