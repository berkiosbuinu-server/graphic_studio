# BERKIOS GRAPHIC v0.7.288 — 50 commandes de génération aléatoire et bibliothèque « Randomy »

## Ce qui est ajouté

### 1. Moteur aléatoire compatible Python (`studio/src/model/random-engine.ts`)
Mersenne Twister MT19937 avec les mêmes algorithmes que CPython 3.12/3.13 : `seed` (entier, grand entier, négatif, texte via SHA-512), `random`, `getrandbits`, `randbytes`, `randrange`/`randint`, `choice`, `choices` (poids), `sample`, `shuffle`, `uniform`, `triangular`, `gauss`, `normalvariate`, `lognormvariate`, `expovariate`, `gammavariate`, `betavariate`, `paretovariate`, `weibullvariate`, `vonmisesvariate`, `binomialvariate`, `getstate`/`setstate`. Même graine, mêmes tirages qu'en Python.

### 2. 50 commandes BERKIOS CODE — catégorie « Génération aléatoire » (alias français et anglais)
| Famille | Nb | Commandes |
|---|---|---|
| État | 7 | `graine-aleatoire` `etat-aleatoire` `restaurer-etat-aleatoire` `flottant-aleatoire` `bits-aleatoires` `octets-aleatoires` `pile-ou-face` |
| Entiers | 5 | `entier-aleatoire` `intervalle-aleatoire` `entier-sous` `binomiale-aleatoire` `booleen-aleatoire` |
| Lois | 11 | `reel-aleatoire` `triangulaire-aleatoire` `gauss-aleatoire` `normale-aleatoire` `lognormale-aleatoire` `exponentielle-aleatoire` `gamma-aleatoire` `beta-aleatoire` `pareto-aleatoire` `weibull-aleatoire` `vonmises-aleatoire` |
| Listes | 9 | `choix-aleatoire` `choix-multiples-aleatoires` `echantillon-aleatoire` `melanger-aleatoire` `echantillon-intervalle` `permutation-aleatoire` `tirer-element` `melanger-texte` `liste-entiers-aleatoires` |
| Jeux | 5 | `lancer-de` `lancer-des` `tirer-carte` `tirage-loto` `choix-pondere` |
| Texte et identifiants | 8 | `lettres-aleatoires` `chiffres-aleatoires` `chaine-aleatoire` `hexa-aleatoire` `nom-aleatoire` `uuid-reproductible` `couleur-aleatoire` `ip-aleatoire` |
| Dates et heures | 2 | `date-aleatoire` `heure-aleatoire` |
| Sécurisé (générateur du système) | 3 | `entier-securise` `jeton-aleatoire` `mot-de-passe-aleatoire` |

Le catalogue passe de 386 à **436 commandes**. Les commandes historiques `aleatoire`, `liste-melanger`, `generer-code` et `generer-identifiant` sont conservées telles quelles (elles utilisent `Math.random`, non reproductible) ; les nouvelles utilisent le générateur à graine, sauf les trois commandes « sécurisées » qui ignorent la graine.

### 3. Bibliothèque `randomy` 1.0.0 (`libraries-repo/libraries/randomy.bkl`)
30 commandes au nom Python (`seed`, `randint`, `choice`, `sample`, `shuffle`, `gauss`, `binomialvariate`, `getstate`, `token_hex`…), chacune aussi en français, espagnol et swahili. Macros vers les commandes intégrées ci-dessus, sans permission. Référence : `libraries-repo/docs/randomy.md`. Publiée dans le catalogue par `node libraries-repo/scripts/build-release.mjs`.

## Vérification
- `studio/tests/random-commands.test.ts` (15 tests) : parité avec des valeurs de référence CPython 3.13, état, erreurs, formats, exécution des 50 commandes en FR et EN.
- `studio/tests/library-randomy.test.ts` (7 tests) : validité, couverture de l'API `random`, noms en 4 langues, conflits de noms, mêmes tirages que Python.
- `component-script-commands.test.ts` mis à jour (436 commandes) ; formation/08 régénérée.
- Suite Studio : 1059 réussis ; les 11 échecs sont préexistants (mêmes échecs sur l'archive d'origine v0.7.287).

## Limites explicites
- **Le port Dart n'est pas fait** : comme pour les 100 commandes de v0.7.283, les nouvelles commandes (et donc Randomy) fonctionnent dans l'aperçu du Studio mais pas encore dans l'application Flutter générée. Dart n'est pas compilable dans cet environnement ; les tables `scripts/generate-dart-script-tables.mjs` n'ont pas été régénérées.
- L'état du générateur est global à la session d'aperçu et n'est pas enregistré dans le projet.
- Une graine décimale (1.5) est lue comme du texte (Python utilise `hash(1.5)`). Les dernières décimales des lois continues peuvent différer d'un ulp de CPython.
- Randomy n'est pas cryptographique ; utiliser `jeton-aleatoire`, `entier-securise`, `mot-de-passe-aleatoire` (ou `token_hex`) pour les secrets.
- Traductions espagnoles et swahilies non relues par des locuteurs natifs.
- `random` est déjà une commande intégrée : le `random()` de Python s'écrit `randomy.random` (ou `hasard`).
- `VERSION.txt` et les numéros de version des paquets n'ont pas été modifiés (l'archive d'origine en contient déjà de discordants).
