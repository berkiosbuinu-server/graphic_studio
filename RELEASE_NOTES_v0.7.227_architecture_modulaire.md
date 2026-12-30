# BERKIOS GRAPHIC v0.7.227 — Architecture modulaire

## Objectif

Démontrer une organisation de projet en fichiers indépendants et communicants : `main.bk`, `src/screens/`, `src/services/` et `src/models/`.

## Fonctionnalités utilisées

- Imports relatifs avec alias : `importer "src/services/session.bk" comme Session`.
- Appels qualifiés : `Session.utilisateurActuel()`.
- Imports imbriqués depuis un écran ou un service.
- Résolution de chaque chemin relativement au fichier importeur.
- Détection des cycles d'import et des alias dupliqués par le parseur Core.
- Exemple exécutable dans `examples/projet-modulaire/`.

## Exécution

Depuis `compiler/` :

`node bin/berkios.mjs core ../examples/projet-modulaire/main.bk`

## Limite de cette étape

Cette version établit et démontre le système modulaire BERKIOS Core. Elle ne prétend pas encore fournir un chargeur universel de composants visuels `.bk` dans toutes les interfaces. L'intégration des écrans déclaratifs au runtime UI sera une étape distincte.
