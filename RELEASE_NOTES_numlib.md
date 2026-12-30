# numLib — l'équivalent de NumPy pour BERKIOS CODE

## Ce qui est ajouté
1. **Moteur** `studio/src/model/numlib-engine.ts` et `numlib-linalg.ts` (modules purs, sans DOM ni dépendance) : tableaux **N-D** en double précision (jusqu'à 8 dimensions, 100 000 valeurs), diffusion (broadcasting) de NumPy, réductions par axe, tranches `a[1:3, ::2, ...]`, formes, tri, ensembles, histogrammes, algèbre linéaire (LU, QR de Householder, Cholesky, Jacobi pour `eigh`, SVD de Jacobi), polynômes, interpolation, convolution, covariance.
2. **164 commandes intégrées** `np-<nom>` (alias `numlib-<nom>`), catégorie « Tableaux numériques », dans `studio/src/model/numlib-commands.ts` (une seule table). Catalogue : 639 → **803 commandes**.
3. **Bibliothèque `numlib` 1.0.0** (`libraries-repo/libraries/numlib.bkl`, générée par `scripts/build-numlib.mjs`) : les mêmes commandes sous leur nom NumPy (`reshape`, `linspace`, `inv`, `polyfit`…) et en français (`remodeler`, `suite-lineaire`, `inverse`…). Aucune permission. Référence complète : `libraries-repo/docs/numlib.md`.

## Pourquoi c'est « facile et rapide »
```text
quand clic
  set "$A" "1, 2; 3, 4"            # une matrice s'écrit à la main
  inv "$Ai" "$A"                   # inverse
  solve "$x" "$A" "5, 6"           # A·x = b
  np_sum "$s" "$A" axis=0          # somme par colonne (sum est déjà pris : np_sum)
  slice "$c" "$A" ":, 0"           # A[:, 0]
  polyfit "$p" "1,2,3,4" "2,4.1,5.9,8.2" 1
```
- Même texte qu'avant pour les matrices (`1, 2; 3, 4`), plus la notation à crochets de NumPy (`[[1, 2], [3, 4]]`) pour 3 dimensions et plus.
- **Indices et axes à partir de 0**, négatifs depuis la fin, comme NumPy (les commandes « Matrices & vecteurs » comptent à partir de 1).
- Performances mesurées (Node 22) : lecture de 100 000 valeurs 19 ms, tri 49 ms, `matmul` 100×100 7 ms, `inv` 100×100 20 ms.

## Vérification
- `studio/tests/numlib.test.ts` : **371 cas comparés à NumPy 2.5.4** (`studio/tests/fixtures/numlib-reference.json`, régénérable par `python3 scripts/gen-numlib-reference.py`) : création, formes, tranches, 20 fonctions binaires avec diffusion, réductions avec/sans axe (2D et 3D), nan, tri, ensembles, produits, `det`/`inv`/`solve`/`qr`/`pinv`/`lstsq`/`norm` (toutes les normes de matrice), polynômes, `interp`, `trapezoid`, `convolve` (3 modes) — tous identiques à 1e-9 près. Plus : reconstruction de A pour `svd` et `eigh`, graine reproductible, 15 messages d'erreur, style de sortie, `setitem`, scénario de régression linéaire.
- `studio/tests/library-numlib.test.ts` (6 tests) : validité, couverture de l'API NumPy sous son nom Python, noms français et alias `np_`, options, sorties multiples.
- Suite Studio : 1 428 tests, 1 418 réussis ; les **10 échecs sont ceux de l'archive d'origine** (mêmes tests). Bridge : 323 tests, mêmes 4 échecs que l'archive d'origine. `libraries-repo` : 4 tests réussis, `build-release` publie 14 bibliothèques.

## Fichiers modifiés (en plus des fichiers ajoutés)
`studio/src/model/component-script-commands.ts` (import + `...NUMLIB_COMMANDS`, placé avant les commandes métier : un test lit les 100 dernières), `studio/src/model/libraries.ts` (limite de commandes par bibliothèque 100 → **200**), `studio/tests/component-script-commands.test.ts` (803 commandes, catégorie), `studio/tests/library-fichiers.test.ts` (les noms NumPy déjà pris sont une exception documentée, comme `random` de Randomy), `scripts/generate-commands-doc.mjs`, `formation/08-cent-nouvelles-commandes.md` (régénéré), `bridge/runtime/berkios_script.dart` (sections générées : alias et syntaxes), `docs/LIBRARIES.md`, `libraries-repo/README.md`, `CHANGELOG.md`.

## Limites explicites
- **Le port Dart n'est pas fait** : les commandes fonctionnent dans l'aperçu du Studio ; les tables d'alias Dart sont régénérées (un test du Bridge l'exige) mais l'exécution dans l'application Flutter n'est pas implémentée, comme pour les matrices, Randomy et golib. Dart n'est pas compilable dans cet environnement ; le Studio (`tsc`, Vite) n'a pas été compilé non plus (dépendances absentes) : vérifié par les tests uniquement.
- Réels uniquement : pas de complexes, de dtype, de tableaux structurés ni de valeurs propres générales (`eigh` : matrices symétriques). Algèbre linéaire en 2D (pas de lots empilés, sauf `matmul` et `dot`). `svd` en mode réduit.
- Les tirages aléatoires (`rand`, `randn`, `random_randint`, `random_choice`, `permutation`) utilisent le générateur à graine de Randomy : reproductibles, **mais pas identiques à ceux de NumPy**.
- Noms NumPy déjà pris par une commande intégrée (35 : `sum`, `min`, `max`, `abs`, `round`, `repeat`, `sqrt`…) : utiliser `numlib.sum`, l'alias `np_sum` ou `np-sum`. `permutation` et `roll` sont aussi définis par Randomy : forme qualifiée si les deux bibliothèques sont ajoutées. Même règle en français (suffixe `-np`, ex. `somme-np`).
- Aucune traduction espagnole ni swahilie (contrairement à golib et Randomy) : noms NumPy et français seulement.
- Précision : double, sorties à 12 chiffres ; les algèbres écrivent 0 pour le bruit < 1e-12 relatif, pas `det` d'une matrice presque singulière (comme NumPy, résultat de l'ordre de 1e-16 possible).
- Limites de la v1 de bibliothèques : le Studio de bureau (Tauri) doit être reconstruit pour embarquer la nouvelle limite de 200 commandes.
