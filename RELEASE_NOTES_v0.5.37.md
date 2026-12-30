# BERKIOS GRAPHIC v0.5.37

## Changements
- La gestion de stock spécialisée persiste désormais les produits et ajustements dans une base SQLite locale.
- Les liaisons déclaratives de widgets sont typées et normalisées dans le modèle du Studio : `binding.modelId`, `binding.field`, `binding.direction` (`two-way`, `read`, `write`).
- Le runtime Flutter hydrate les champs liés depuis le dernier enregistrement du modèle et sauvegarde les modifications des champs de saisie/cases à cocher.
- Les événements `load`, `change` et `submit` sont déclenchés aux moments prévus.

## Vérification
Les tests Node du Bridge vérifient le code généré. La compilation Flutter native n'est pas revendiquée et doit être exécutée avec le SDK Flutter installé.

## Compatibilité
Les projets existants sans `binding` conservent leur comportement antérieur.
