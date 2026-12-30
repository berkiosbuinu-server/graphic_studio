# BERKIOS GRAPHIC v0.7.3 — État des champs et lecture de fichiers

## Corrections

- Les champs de saisie conservent leur valeur dans l’état du formulaire lorsqu’un rendu de l’interface est déclenché.
- La lecture d’un fichier texte vers un champ de saisie mémorise le contenu avant de reconstruire le canevas : le contenu n’est donc plus perdu au rendu suivant.
- Les modifications de champs et de zones de texte sont mémorisées dans l’état du formulaire.
- La réinitialisation du formulaire efface l’ensemble des valeurs mémorisées et remet à zéro les contrôles visibles.

## Vérifications

- `npm run typecheck` : réussi.
- `npm test` : 107 tests réussis, 0 échec.
- `npm run build` : non exécuté jusqu’au bout dans cet environnement, car les dépendances locales du Studio ne sont pas installées (`vite: not found`). Exécuter `npm install` dans `studio/`, puis `npm run build` pour vérifier le bundle de production.
