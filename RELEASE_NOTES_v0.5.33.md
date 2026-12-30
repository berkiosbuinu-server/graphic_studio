# BERKIOS GRAPHIC v0.5.33

## Schéma de projet : première étape P1

- Ajout de `docs/berkios-project.schema.json`, définition JSON Schema 2020-12 pour les projets `schemaVersion: "1.2"`.
- Ajout de `docs/SCHEMA.md` expliquant le format courant et la compatibilité historique.
- Les champs additionnels sont tolérés pour préserver les extensions du projet.

## Limites explicites

Cette livraison **ne prétend pas achever le schéma 1.3**. Les modèles de données, les événements/actions multiples, la disposition flex/grille, l'usage des modèles au runtime Flutter et les nouveaux composants natifs restent à développer. Le format courant reste 1.2 pour éviter de casser les projets existants.

## Vérifications

La structure JSON Schema a été générée et contrôlée comme JSON valide. Les tests TypeScript, Bridge et Flutter n'ont pas été relancés dans cette étape.
