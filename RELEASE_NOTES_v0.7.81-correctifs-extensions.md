# Correctifs extensions natives — v0.7.81

## Correctifs
- Ajout des libellés, icônes, noms de base, styles et dimensions par défaut pour le type natif `pdfreader` afin de satisfaire le typage exhaustif du Studio.
- Icône dédiée au lecteur PDF pour éviter les doublons dans le catalogue de composants.
- Confirmation d'installation des extensions natives via la boîte de dialogue intégrée (`askConfirm`) plutôt que `window.confirm`.
- Description du composant PDF ramenée à la limite de 120 caractères du catalogue.
- Test du catalogue mis à jour pour 283 composants et test d'exemple adapté aux composants natifs autonomes qui ne nécessitent pas de script BERKIOS CODE.

## Vérifications exécutées
- `tsc -p studio/tsconfig.json --noEmit` : réussi avec le TypeScript global disponible.
- `NODE_OPTIONS=--experimental-strip-types node --test bridge/tests/*.test.mjs` : 96/96 réussis sous Node 22.16.0.
- Tests Studio : 479/480 réussis. Un échec restant préexistant et hors périmètre de ce correctif concerne la couverture FilePicker / `renderAttachmentList` (`studio/tests/form-components-coverage.test.ts`).
- L'installation des dépendances npm n'a pas abouti dans l'environnement de vérification ; le build Vite complet n'a donc pas été exécuté.
