# BERKIOS GRAPHIC v0.7.110 — Verrouillage des adaptateurs natifs

## Changements
- Le générateur embarque les adaptateurs Flutter réellement utilisés dans `berkios-extensions/<id>/...`.
- `berkios.lock` contient désormais une liste `files` avec le chemin et l’empreinte SHA-256 de chaque adaptateur embarqué.
- `verify-berkios-lock.mjs` vérifie le manifeste **et** chaque adaptateur avant la compilation ou la création de l’installateur.
- Les chemins absolus, traversées de répertoires, empreintes invalides et entrées de fichiers dupliquées dans le verrou sont refusés.
- Le Studio passe en `0.7.110`, le Bridge en `0.7.40`.

## Validation
Les tests Bridge doivent confirmer la génération, le contrôle du verrou, et le refus d’un adaptateur modifié après génération. Cette version ne prétend pas valider un build Flutter complet.
