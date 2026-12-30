# BERKIOS GRAPHIC v0.7.187 — Correction des contrats de modules

## Changements
- Ajout des types `ModuleContract`, `ModuleContractParam` et `ModuleContractReturn` au modèle du projet.
- Conservation du contrat public des interfaces lors du parsing et de la sérialisation JSON.
- Conservation des arguments `args` des actions qui ouvrent une interface.
- Filtrage des noms de paramètres invalides lors de la lecture d'un projet.
- Le manifeste du projet modulaire continue d'exposer le contrat du module.

## Vérifications effectuées
- `studio`: typecheck TypeScript réussi (`npm run typecheck`).
- Tests ciblés `module-contracts.test.ts`: 6/6 réussis.
- Tests Studio complets: 893/893 réussis.
- `npm run build`: non exécuté jusqu'au bout, car le paquet `vite` n'est pas installé dans cet environnement (`vite: not found`).

## Limite connue
La compilation de production Vite reste à valider dans un environnement où les dépendances npm du Studio sont installées (`npm install` dans `studio/`).
