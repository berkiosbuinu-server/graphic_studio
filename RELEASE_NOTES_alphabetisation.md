# BERKIOS GRAPHIC — Exemple « Lire et écrire » (alphabétisation syllabique)

## Ajouté
- `examples/application/education/` : application d'alphabétisation (README, projet `.berkios.json`).
- `scripts/build-alphabetisation-example.mjs` : générateur ; le contenu (consonnes, voyelles, mots, modèles d'écriture, dictée) est défini en tête de fichier.
- `studio/tests/example-alphabetisation.test.ts` : 12 tests (hôte simulé).
- Entrées dans `examples/INDEX.md`, `examples/README.md`, `CHANGELOG.md`.

## Base
Appliqué par-dessus les patchs `BERKIOS_patch_matrices_vecteurs` (v0.7.297) et `BERKIOS_patch_matrices_audio` (v0.7.298, cumulatif) : la voix repose sur la commande `dire` de la catégorie « Audio ».

## Constats pendant la réalisation
1. `couleur "t_{$k}"` : la cible n'est pas interpolée → une ligne par consonne.
2. `si cond alors f` suivi de `sauf-si cond alors g` : si `f` attend (`attendre`) puis change l'état, `g` est évalué sur le nouvel état et peut s'exécuter à tort. Solution : calculer `$bon` avant les actions.
3. Un nom de fonction ne peut pas être celui d'une commande, alias compris (`choisir`, `afficher` = `show`, `verifier`, `nouveau`).

## Limites
Voir `examples/application/education/README.md` : voix absente de l'application Flutter (port Dart des commandes Audio non fait), tracé libre propre au Studio, rendu sonore non écouté ici.
