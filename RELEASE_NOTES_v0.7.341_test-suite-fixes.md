# v0.7.341 — correction des régressions et synchronisation des artefacts

## Corrections

- Régénération de `bridge/engines/site/datatable.generated.mjs` depuis la source TypeScript.
- Régénération des tables de commandes/alias et des spécifications DataTable du runtime Dart.
- Synchronisation du registre JSON du compilateur avec le registre Bridge (313 commandes).
- Restauration de l’exemple `11-carnet-depenses-100-commandes.berkios.json` à l’aide de son générateur officiel.
- Correction du dispatch Dart de `gcdextra` (PGCD de deux entiers).
- Mise à jour des tests DataGrid et des contrats de parité : ils vérifient désormais la signature réellement générée et distinguent les alias/fonctions des commandes directement dispatchées.

## Validation

Commande : `NODE_OPTIONS=--experimental-strip-types node --test bridge/tests/*.test.mjs`

- 397 tests exécutés
- 393 réussis
- 0 échec
- 4 ignorés

Les vérifications `--check` des tables Dart, du DataTable web et du registre compilateur sont également exécutées avant livraison.

## Limites de validation

- Node disponible pendant cette validation : 22.16 ; le projet demande Node 22.18+. Le flag `--experimental-strip-types` est donc propagé aux tests via `NODE_OPTIONS`.
- Flutter/Dart n’est pas installé dans l’environnement de préparation. La compilation native Flutter doit être confirmée sur le poste de développement.
- Le runtime PDF `pdflab` demeure documenté comme non raccordé au runtime Dart natif.
