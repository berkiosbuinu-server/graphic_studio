# numLib — NumPy pour BERKIOS CODE

Bibliothèque `numlib` 1.0.0 — 164 commandes, aucune permission. Les mêmes commandes existent comme commandes intégrées `np-<nom>` (catégorie « Tableaux numériques » du Studio), sans installation.

## En deux minutes

```text
quand clic
  # vecteurs et matrices s'écrivent comme à la main
  set "$A" "1, 2; 3, 4"
  inv "$Ai" "$A"                      # inverse
  solve "$x" "$A" "5, 6"               # résout A·x = b
  np_sum "$s" "$A" axis=0              # somme de chaque colonne (sum est déjà pris : np_sum)
  slice "$p" "$A" ":, 0"               # première colonne, comme A[:, 0]
  linspace "$t" 0 1 5                  # 0, 0.25, 0.5, 0.75, 1
  polyfit "$c" "1,2,3,4" "2,4.1,5.9,8.2" 1
```

## Format des tableaux

- **Texte** (jusqu'à 2 dimensions) : vecteur `1, 2, 3` ; matrice `1, 2; 3, 4` ; une seule ligne `1, 2, 3;` ; scalaire `5`. Identique aux commandes « Matrices & vecteurs ».
- **Crochets** (toutes dimensions, comme NumPy) : `[[1, 2], [3, 4]]`, `[[[1, 2]], [[3, 4]]]`, `[]`. Au-delà de 2 dimensions, la sortie est toujours en crochets.
- Le résultat reprend le style du **premier tableau** donné à la commande.
- Valeurs : décimaux avec le **point**, `nan`, `inf`, `-inf`, `true`/`false` (lus comme 1/0). Sorties à 12 chiffres significatifs.
- Les comparaisons (`equal`, `greater`, `isnan`…) donnent des tableaux de 1/0 ; `any`, `all`, `allclose`, `array_equal` donnent `true`/`false`.
- Limites : 100 000 valeurs et 8 dimensions par tableau.

## Conventions

- **Indices et axes comme NumPy** : à partir de **0**, les négatifs comptent depuis la fin (`-1` = dernier). (Les commandes « Matrices & vecteurs » comptent à partir de 1.)
- **Options nommées** : `axis=0` (ou `axe=0`), `ddof=1`, `decimals=2`, `side=right`, `mode=same`, `k=1`… ; `axis=none` = tout le tableau. Une option peut valoir une variable : `axis=$n`.
- **Diffusion (broadcasting)** : `add "$r" "[[1],[2]]" "[10, 20]"` donne `[[11, 21], [12, 22]]`, règles de NumPy.
- **Tranches** : `slice "$r" "$a" "1:3, ::2"`, `"..., 0"`, `"-1"`, `"::-1"`, `newaxis` ; `setitem` écrit dans une zone : `setitem "$a" "0, 1:3" 9`.
- **Plusieurs sorties** : `qr "$Q" "$R" "$A"`, `svd "$U" "$S" "$Vt" "$A"`, `eigh "$w" "$V" "$A"`, `unique_counts "$v" "$n" "$a"`, `histogram "$n" "$bornes" "$a" 5`.
- **Aléatoire** : `rand`, `randn`, `random_randint`, `random_choice`, `permutation` utilisent le générateur à graine de Randomy (`graine-aleatoire 42`) : reproductible, mais **pas les mêmes tirages que NumPy**.

## Noms déjà pris par une commande intégrée

Ces noms NumPy existent déjà dans BERKIOS CODE ou dans une autre bibliothèque : écrivez la forme qualifiée `numlib.<nom>` ou l'alias `np_<nom>` (ou la commande intégrée `np-<nom>`).

`permutation`, `roll`, `repeat`, `abs`, `sqrt`, `exp`, `expm1`, `log`, `log2`, `log10`, `log1p`, `sin`, `cos`, `tan`, `sinh`, `cosh`, `tanh`, `floor`, `ceil`, `trunc`, `sign`, `round`, `mod`, `power`, `maximum`, `minimum`, `hypot`, `gcd`, `lcm`, `sum`, `median`, `min`, `max`, `percentile`, `average`

## Création (18)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `array "Résultat" "Texte"` | `tableau-num`, `creer-tableau`, `np-array` | Lit un tableau (« 1, 2; 3, 4 » ou « [[1, 2], [3, 4]] ») et le réécrit proprement (true/false deviennent 1/0). Style crochets si le texte en contient. |
| `zeros "Résultat" "forme"` | `zeros-tableau`, `np-zeros` | Tableau de zéros ; forme « 3 » ou « 2, 3 » (numpy.zeros). |
| `ones "Résultat" "forme"` | `uns-tableau`, `np-ones` | Tableau de uns (numpy.ones). |
| `full "Résultat" "forme" valeur` | `tableau-rempli`, `np-full` | Tableau rempli d'une valeur (numpy.full). |
| `eye "Résultat" n [m] [k=d]` | `identity`, `identite`, `matrice-unite`, `np-eye` | Matrice identité n×m avec la diagonale décalée de k (numpy.eye ; identity n = eye n). |
| `arange "Résultat" [début] fin [pas]` | `suite`, `plage`, `np-arange` | Suite régulière : arange 5 → 0..4 ; arange 2 10 3 → 2, 5, 8 (fin exclue, numpy.arange). |
| `linspace "Résultat" début fin [nombre] [endpoint=false]` | `suite-lineaire`, `np-linspace` | Nombre de points régulièrement espacés (50 par défaut), fin incluse sauf endpoint=false (numpy.linspace). |
| `logspace "Résultat" début fin [nombre] [base=b]` | `suite-log`, `np-logspace` | Points espacés en échelle logarithmique : base^début … base^fin (numpy.logspace). |
| `diag "Résultat" "Tableau" [k=d]` | `diagonale`, `np-diag` | Vecteur → matrice diagonale ; matrice → sa diagonale d (numpy.diag). |
| `tril "Résultat" "Tableau" [k=d]` | `triangle-inferieur`, `np-tril` | Garde le triangle inférieur (zéro au-dessus de la diagonale d) (numpy.tril). |
| `triu "Résultat" "Tableau" [k=d]` | `triangle-superieur`, `np-triu` | Garde le triangle supérieur (zéro sous la diagonale d) (numpy.triu). |
| `zeros_like "Résultat" "Tableau"` | `zeros-comme`, `np-zeros-like` | Zéros de la même forme que le tableau (numpy.zeros_like). |
| `ones_like "Résultat" "Tableau"` | `uns-comme`, `np-ones-like` | Uns de la même forme que le tableau (numpy.ones_like). |
| `rand "Résultat" ["forme"]` | `aleatoire-uniforme`, `np-rand` | Réels uniformes dans [0, 1) ; même générateur à graine que Randomy (graine-aleatoire / seed), mais pas les mêmes tirages que NumPy. |
| `randn "Résultat" ["forme"]` | `aleatoire-normal`, `np-randn` | Réels de loi normale centrée réduite (générateur à graine de Randomy). |
| `random_randint "Résultat" bas [haut] ["forme"]` | `entiers-aleatoires`, `np-random-randint` | Entiers aléatoires dans [bas, haut) ; avec une seule borne : [0, bas) (numpy.random.randint). |
| `random_choice "Résultat" "Tableau" [taille] [replace=false]` | `choix-aleatoire-np`, `np-random-choice` | Tire des éléments du vecteur (ou de 0..n-1 si un entier est donné), avec remise par défaut (numpy.random.choice). |
| `permutation "Résultat" "Tableau"` | `np_permutation`, `permuter-aleatoire`, `np-permutation` | Mélange aléatoire : un entier n donne une permutation de 0..n-1 ; un tableau est mélangé le long de son premier axe (numpy.random.permutation). |

## Forme (18)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `shape "Résultat" "Tableau"` | `forme`, `np-shape` | Dimensions du tableau (« 2, 3 »). |
| `ndim "Résultat" "Tableau"` | `dimensions`, `np-ndim` | Nombre de dimensions (0 pour un scalaire, 1 vecteur, 2 matrice). |
| `size "Résultat" "Tableau"` | `taille`, `np-size` | Nombre total de valeurs. |
| `reshape "Résultat" "Tableau" "forme"` | `remodeler`, `np-reshape` | Change la forme sans changer les valeurs ; un -1 est calculé (« -1, 2 »). |
| `ravel "Résultat" "Tableau"` | `flatten`, `aplatir`, `np-ravel` | Aplatit en vecteur, ligne après ligne (numpy.ravel / flatten). |
| `transpose "Résultat" "Tableau" ["axes"]` | `transposer`, `np-transpose` | Transposée ; en 3D et plus, ordre des axes optionnel (« 1, 0, 2 »). |
| `swapaxes "Résultat" "Tableau" axe1 axe2` | `echanger-axes`, `np-swapaxes` | Échange deux axes (numpy.swapaxes). |
| `expand_dims "Résultat" "Tableau" axe` | `ajouter-axe`, `np-expand-dims` | Insère un axe de taille 1 (numpy.expand_dims). |
| `squeeze "Résultat" "Tableau" [axis=n]` | `retirer-axes`, `np-squeeze` | Supprime les axes de taille 1 (tous, ou celui indiqué). |
| `concatenate "Résultat" "A" "B" … [axis=n]` | `concat-np`, `concatener-np`, `np-concatenate` | Assemble des tableaux le long d'un axe existant (0 par défaut ; axis=none aplatit) — jusqu'à 7 tableaux. |
| `stack "Résultat" "A" "B" … [axis=n]` | `empiler`, `np-stack` | Empile des tableaux de même forme sur un NOUVEL axe (0 par défaut). |
| `vstack "Résultat" "A" "B" …` | `empiler-lignes`, `np-vstack` | Empile verticalement (les vecteurs deviennent des lignes). |
| `hstack "Résultat" "A" "B" …` | `empiler-colonnes`, `np-hstack` | Empile horizontalement (colle les colonnes ; vecteurs bout à bout). |
| `flip "Résultat" "Tableau" [axis=n]` | `inverser-ordre`, `np-flip` | Inverse l'ordre des éléments le long d'un axe (tous les axes par défaut). |
| `roll "Résultat" "Tableau" décalage [axis=n]` | `np_roll`, `decaler`, `np-roll` | Décalage circulaire ; sans axe, le tableau est aplati puis remis en forme. |
| `repeat "Résultat" "Tableau" fois [axis=n]` | `np_repeat`, `repeter-elements`, `np-repeat` | Répète chaque élément (fois : un entier, ou un vecteur — un nombre par élément). |
| `tile "Résultat" "Tableau" "fois"` | `paver`, `np-tile` | Répète le tableau entier (fois : « 3 » ou « 2, 3 ») (numpy.tile). |
| `delete "Résultat" "Tableau" "indices" [axis=n]` | `supprimer-elements`, `np-delete` | Supprime des éléments (ou lignes/colonnes avec axis) par indice (numpy.delete). |

## Indexation (7)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `item "Résultat" "Tableau" i [j …]` | `element-np`, `np-item` | Valeur à la position donnée (un indice par dimension, à partir de 0 ; -1 = dernier). |
| `slice "Résultat" "Tableau" "indexation"` | `tranche`, `np-slice` | Extrait comme a[...] en Python : « 1:3, ::2 », « -1 », « ..., 0 » ; un entier retire sa dimension. |
| `setitem "Tableau" "indexation" valeur` | `modifier-element`, `np-setitem` | Équivalent de a[...] = valeur : remplace la zone désignée (« 0, 1:3 ») par un nombre ou un tableau diffusable ; modifie le tableau cible. |
| `take "Résultat" "Tableau" "indices" [axis=n]` | `prendre`, `np-take` | Éléments aux indices donnés, sur un axe ou dans le tableau aplati (numpy.take). |
| `mask "Résultat" "Tableau" "masque"` | `filtrer-masque`, `np-mask` | a[masque] : garde les éléments où le masque (0/1, true/false) est vrai ; résultat à une dimension. |
| `where "Résultat" "condition" "si-vrai" "si-faux"` | `selectionner`, `np-where` | Choisit terme à terme : valeur de si-vrai là où la condition est non nulle, sinon de si-faux (numpy.where). |
| `argwhere "Résultat" "Tableau"` | `positions-non-nulles`, `np-argwhere` | Positions (une ligne par élément) des valeurs non nulles (numpy.argwhere). |

## Fonctions terme à terme (59)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `abs "Résultat" "Tableau"` | `np_abs`, `valeur-absolue`, `np-abs` | Valeur absolue. Appliquée à chaque valeur (numpy.abs). |
| `sqrt "Résultat" "Tableau"` | `np_sqrt`, `racine-carree`, `np-sqrt` | Racine carrée (nan pour un négatif). Appliquée à chaque valeur (numpy.sqrt). |
| `cbrt "Résultat" "Tableau"` | `racine-cubique-np`, `np-cbrt` | Racine cubique. Appliquée à chaque valeur (numpy.cbrt). |
| `square "Résultat" "Tableau"` | `carre`, `np-square` | Carré. Appliquée à chaque valeur (numpy.square). |
| `exp "Résultat" "Tableau"` | `np_exp`, `exponentielle-np`, `np-exp` | Exponentielle e^x. Appliquée à chaque valeur (numpy.exp). |
| `expm1 "Résultat" "Tableau"` | `np_expm1`, `exponentielle-moins-un-np`, `np-expm1` | e^x − 1 (précis près de 0). Appliquée à chaque valeur (numpy.expm1). |
| `log "Résultat" "Tableau"` | `np_log`, `logarithme-neperien-np`, `np-log` | Logarithme népérien. Appliquée à chaque valeur (numpy.log). |
| `log2 "Résultat" "Tableau"` | `np_log2`, `logarithme-base2`, `np-log2` | Logarithme base 2. Appliquée à chaque valeur (numpy.log2). |
| `log10 "Résultat" "Tableau"` | `np_log10`, `logarithme-decimal`, `np-log10` | Logarithme décimal. Appliquée à chaque valeur (numpy.log10). |
| `log1p "Résultat" "Tableau"` | `np_log1p`, `logarithme-un-plus`, `np-log1p` | ln(1 + x) (précis près de 0). Appliquée à chaque valeur (numpy.log1p). |
| `sin "Résultat" "Tableau"` | `np_sin`, `sinus-np`, `np-sin` | Sinus (radians). Appliquée à chaque valeur (numpy.sin). |
| `cos "Résultat" "Tableau"` | `np_cos`, `cosinus-np`, `np-cos` | Cosinus (radians). Appliquée à chaque valeur (numpy.cos). |
| `tan "Résultat" "Tableau"` | `np_tan`, `tangente-np`, `np-tan` | Tangente (radians). Appliquée à chaque valeur (numpy.tan). |
| `arcsin "Résultat" "Tableau"` | `arc-sinus`, `np-arcsin` | Arc sinus (radians). Appliquée à chaque valeur (numpy.arcsin). |
| `arccos "Résultat" "Tableau"` | `arc-cosinus`, `np-arccos` | Arc cosinus (radians). Appliquée à chaque valeur (numpy.arccos). |
| `arctan "Résultat" "Tableau"` | `arc-tangente`, `np-arctan` | Arc tangente (radians). Appliquée à chaque valeur (numpy.arctan). |
| `sinh "Résultat" "Tableau"` | `np_sinh`, `sinus-hyperbolique-np`, `np-sinh` | Sinus hyperbolique. Appliquée à chaque valeur (numpy.sinh). |
| `cosh "Résultat" "Tableau"` | `np_cosh`, `cosinus-hyperbolique-np`, `np-cosh` | Cosinus hyperbolique. Appliquée à chaque valeur (numpy.cosh). |
| `tanh "Résultat" "Tableau"` | `np_tanh`, `tangente-hyperbolique-np`, `np-tanh` | Tangente hyperbolique. Appliquée à chaque valeur (numpy.tanh). |
| `floor "Résultat" "Tableau"` | `np_floor`, `plancher-np`, `np-floor` | Plus grand entier ≤ x. Appliquée à chaque valeur (numpy.floor). |
| `ceil "Résultat" "Tableau"` | `np_ceil`, `plafond-np`, `np-ceil` | Plus petit entier ≥ x. Appliquée à chaque valeur (numpy.ceil). |
| `trunc "Résultat" "Tableau"` | `np_trunc`, `tronquer-np`, `np-trunc` | Partie entière (vers zéro). Appliquée à chaque valeur (numpy.trunc). |
| `sign "Résultat" "Tableau"` | `np_sign`, `signe`, `np-sign` | Signe : -1, 0 ou 1. Appliquée à chaque valeur (numpy.sign). |
| `negative "Résultat" "Tableau"` | `oppose`, `np-negative` | Opposé −x. Appliquée à chaque valeur (numpy.negative). |
| `reciprocal "Résultat" "Tableau"` | `inverse-terme`, `np-reciprocal` | Inverse 1/x. Appliquée à chaque valeur (numpy.reciprocal). |
| `radians "Résultat" "Tableau"` | `en-radians`, `np-radians` | Degrés → radians. Appliquée à chaque valeur (numpy.radians). |
| `degrees "Résultat" "Tableau"` | `en-degres`, `np-degrees` | Radians → degrés. Appliquée à chaque valeur (numpy.degrees). |
| `isnan "Résultat" "Tableau"` | `est-nan`, `np-isnan` | 1 si la valeur est nan, sinon 0. Appliquée à chaque valeur (numpy.isnan). |
| `isinf "Résultat" "Tableau"` | `est-inf`, `np-isinf` | 1 si la valeur est infinie, sinon 0. Appliquée à chaque valeur (numpy.isinf). |
| `isfinite "Résultat" "Tableau"` | `est-fini`, `np-isfinite` | 1 si la valeur est finie, sinon 0. Appliquée à chaque valeur (numpy.isfinite). |
| `logical_not "Résultat" "Tableau"` | `non-logique`, `np-logical-not` | 1 si la valeur est nulle, sinon 0. Appliquée à chaque valeur (numpy.logical_not). |
| `round "Résultat" "Tableau" [decimals=n]` | `np_round`, `around`, `arrondi-tableau`, `np-round` | Arrondit à n décimales (0 par défaut ; n négatif = dizaines…) ; demi-valeurs vers le pair, comme NumPy. |
| `clip "Résultat" "Tableau" min max` | `borner-np`, `np-clip` | Borne les valeurs entre min et max (« none » pour une borne absente). |
| `nan_to_num "Résultat" "Tableau" [nan] [posinf=x] [neginf=x]` | `nan-en-nombre`, `np-nan-to-num` | Remplace nan (0 par défaut) et les infinis par des nombres finis (numpy.nan_to_num). |
| `add "Résultat" "A" "B"` | `additionner`, `np-add` | Somme terme à terme, avec diffusion des dimensions (numpy.add). |
| `subtract "Résultat" "A" "B"` | `soustraire`, `np-subtract` | Différence A − B, avec diffusion des dimensions (numpy.subtract). |
| `multiply "Résultat" "A" "B"` | `multiplier`, `np-multiply` | Produit terme à terme, avec diffusion des dimensions (numpy.multiply). |
| `divide "Résultat" "A" "B"` | `diviser`, `np-divide` | Quotient A / B (inf ou nan si B vaut 0), avec diffusion des dimensions (numpy.divide). |
| `floor_divide "Résultat" "A" "B"` | `division-entiere`, `np-floor-divide` | Quotient entier (arrondi par défaut), avec diffusion des dimensions (numpy.floor_divide). |
| `mod "Résultat" "A" "B"` | `np_mod`, `remainder`, `reste`, `np-mod` | Reste de la division (du signe de B, comme Python), avec diffusion des dimensions (numpy.mod). |
| `power "Résultat" "A" "B"` | `np_power`, `puissance-np`, `np-power` | A puissance B, avec diffusion des dimensions (numpy.power). |
| `maximum "Résultat" "A" "B"` | `np_maximum`, `maximum-terme`, `np-maximum` | Plus grande des deux valeurs, avec diffusion des dimensions (numpy.maximum). |
| `minimum "Résultat" "A" "B"` | `np_minimum`, `minimum-terme`, `np-minimum` | Plus petite des deux valeurs, avec diffusion des dimensions (numpy.minimum). |
| `arctan2 "Résultat" "A" "B"` | `arc-tangente2`, `np-arctan2` | Angle de (B, A) en radians, avec diffusion des dimensions (numpy.arctan2). |
| `hypot "Résultat" "A" "B"` | `np_hypot`, `hypotenuse-np`, `np-hypot` | √(A² + B²), avec diffusion des dimensions (numpy.hypot). |
| `gcd "Résultat" "A" "B"` | `np_gcd`, `pgcd-np`, `np-gcd` | Plus grand commun diviseur (entiers), avec diffusion des dimensions (numpy.gcd). |
| `lcm "Résultat" "A" "B"` | `np_lcm`, `ppcm-np`, `np-lcm` | Plus petit commun multiple (entiers), avec diffusion des dimensions (numpy.lcm). |
| `equal "Résultat" "A" "B"` | `egal`, `np-equal` | 1 si A = B, avec diffusion des dimensions (numpy.equal). |
| `not_equal "Résultat" "A" "B"` | `different`, `np-not-equal` | 1 si A ≠ B, avec diffusion des dimensions (numpy.not_equal). |
| `greater "Résultat" "A" "B"` | `superieur`, `np-greater` | 1 si A > B, avec diffusion des dimensions (numpy.greater). |
| `greater_equal "Résultat" "A" "B"` | `superieur-ou-egal`, `np-greater-equal` | 1 si A ≥ B, avec diffusion des dimensions (numpy.greater_equal). |
| `less "Résultat" "A" "B"` | `inferieur`, `np-less` | 1 si A < B, avec diffusion des dimensions (numpy.less). |
| `less_equal "Résultat" "A" "B"` | `inferieur-ou-egal`, `np-less-equal` | 1 si A ≤ B, avec diffusion des dimensions (numpy.less_equal). |
| `logical_and "Résultat" "A" "B"` | `et-logique`, `np-logical-and` | 1 si A et B sont non nuls, avec diffusion des dimensions (numpy.logical_and). |
| `logical_or "Résultat" "A" "B"` | `ou-logique`, `np-logical-or` | 1 si A ou B est non nul, avec diffusion des dimensions (numpy.logical_or). |
| `logical_xor "Résultat" "A" "B"` | `ou-exclusif`, `np-logical-xor` | 1 si exactement l'un des deux est non nul, avec diffusion des dimensions (numpy.logical_xor). |
| `isclose "Résultat" "A" "B" [rtol=x] [atol=x]` | `proche`, `np-isclose` | 1 là où \|A − B\| ≤ atol + rtol·\|B\| (rtol 1e-5, atol 1e-8) (numpy.isclose). |
| `allclose "Résultat" "A" "B" [rtol=x] [atol=x]` | `tous-proches`, `np-allclose` | true si tous les éléments sont proches (numpy.allclose). |
| `array_equal "Résultat" "A" "B"` | `tableaux-egaux`, `np-array-equal` | true si les deux tableaux ont la même forme et les mêmes valeurs. |

## Réductions et statistiques (26)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `sum "Résultat" "Tableau" [axis=n]` | `np_sum`, `somme-np`, `np-sum` | Somme. Sur tout le tableau, ou le long d'un axe (numpy.sum). |
| `prod "Résultat" "Tableau" [axis=n]` | `produit-np`, `np-prod` | Produit. Sur tout le tableau, ou le long d'un axe (numpy.prod). |
| `mean "Résultat" "Tableau" [axis=n]` | `moyenne-np`, `np-mean` | Moyenne. Sur tout le tableau, ou le long d'un axe (numpy.mean). |
| `median "Résultat" "Tableau" [axis=n]` | `np_median`, `mediane-np`, `np-median` | Médiane. Sur tout le tableau, ou le long d'un axe (numpy.median). |
| `std "Résultat" "Tableau" [axis=n] [ddof=d]` | `ecart-type-np`, `np-std` | Écart type (ddof=1 pour l'échantillon). Sur tout le tableau, ou le long d'un axe (numpy.std). |
| `var "Résultat" "Tableau" [axis=n] [ddof=d]` | `variance-np`, `np-var` | Variance (ddof=1 pour l'échantillon). Sur tout le tableau, ou le long d'un axe (numpy.var). |
| `min "Résultat" "Tableau" [axis=n]` | `np_min`, `amin`, `plus-petit`, `np-min` | Plus petite valeur (nan si une valeur est nan). Sur tout le tableau, ou le long d'un axe (numpy.min). |
| `max "Résultat" "Tableau" [axis=n]` | `np_max`, `amax`, `plus-grand`, `np-max` | Plus grande valeur (nan si une valeur est nan). Sur tout le tableau, ou le long d'un axe (numpy.max). |
| `ptp "Résultat" "Tableau" [axis=n]` | `etendue-np`, `np-ptp` | Étendue : max − min. Sur tout le tableau, ou le long d'un axe (numpy.ptp). |
| `argmin "Résultat" "Tableau" [axis=n]` | `indice-min`, `np-argmin` | Indice de la plus petite valeur (dans le tableau aplati sans axe). Sur tout le tableau, ou le long d'un axe (numpy.argmin). |
| `argmax "Résultat" "Tableau" [axis=n]` | `indice-max`, `np-argmax` | Indice de la plus grande valeur (dans le tableau aplati sans axe). Sur tout le tableau, ou le long d'un axe (numpy.argmax). |
| `count_nonzero "Résultat" "Tableau" [axis=n]` | `compter-non-nuls`, `np-count-nonzero` | Nombre de valeurs non nulles. Sur tout le tableau, ou le long d'un axe (numpy.count_nonzero). |
| `nansum "Résultat" "Tableau" [axis=n]` | `somme-sans-nan`, `np-nansum` | Somme en ignorant les nan. Sur tout le tableau, ou le long d'un axe (numpy.nansum). |
| `nanmean "Résultat" "Tableau" [axis=n]` | `moyenne-sans-nan`, `np-nanmean` | Moyenne en ignorant les nan. Sur tout le tableau, ou le long d'un axe (numpy.nanmean). |
| `nanmin "Résultat" "Tableau" [axis=n]` | `min-sans-nan`, `np-nanmin` | Plus petite valeur en ignorant les nan. Sur tout le tableau, ou le long d'un axe (numpy.nanmin). |
| `nanmax "Résultat" "Tableau" [axis=n]` | `max-sans-nan`, `np-nanmax` | Plus grande valeur en ignorant les nan. Sur tout le tableau, ou le long d'un axe (numpy.nanmax). |
| `any "Résultat" "Tableau" [axis=n]` | `au-moins-un`, `np-any` | true si au moins une valeur est non nulle ; avec un axe, un tableau de 1/0 (numpy.any). |
| `all "Résultat" "Tableau" [axis=n]` | `tous`, `np-all` | true si toutes les valeurs sont non nulles ; avec un axe, un tableau de 1/0 (numpy.all). |
| `percentile "Résultat" "Tableau" q [axis=n]` | `np_percentile`, `centile`, `np-percentile` | Percentile q (de 0 à 100), interpolation linéaire (numpy.percentile). |
| `quantile "Résultat" "Tableau" q [axis=n]` | `quantile-valeur`, `np-quantile` | Quantile q (de 0 à 1), interpolation linéaire (numpy.quantile). |
| `average "Résultat" "Tableau" ["poids"] [axis=n]` | `np_average`, `moyenne-ponderee-np`, `np-average` | Moyenne pondérée : poids de même forme que le tableau, ou un vecteur le long de l'axe (numpy.average). |
| `cumsum "Résultat" "Tableau" [axis=n]` | `somme-cumulee`, `np-cumsum` | Sommes cumulées (numpy.cumsum ; sans axe, le tableau est aplati). |
| `cumprod "Résultat" "Tableau" [axis=n]` | `produit-cumule`, `np-cumprod` | Produits cumulés (numpy.cumprod ; sans axe, le tableau est aplati). |
| `diff "Résultat" "Tableau" [n] [axis=n]` | `differences`, `np-diff` | Différences entre éléments consécutifs (n fois), le long du dernier axe par défaut (numpy.diff). |
| `cov "Résultat" "Tableau" ["y"] [ddof=d]` | `covariance-np`, `np-cov` | Matrice de covariance (une variable par ligne, ddof=1) (numpy.cov). |
| `corrcoef "Résultat" "Tableau" ["y"]` | `correlation-np`, `np-corrcoef` | Coefficients de corrélation de Pearson (une variable par ligne) (numpy.corrcoef). |

## Tri, ensembles et comptage (11)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `sort "Résultat" "Tableau" [axis=n]` | `trier`, `np-sort` | Trie par ordre croissant le long du dernier axe (axis=none : tableau aplati) ; nan à la fin (numpy.sort). |
| `argsort "Résultat" "Tableau" [axis=n]` | `indices-tri`, `np-argsort` | Indices qui trient le tableau (tri stable) (numpy.argsort). |
| `unique "Résultat" "Tableau"` | `valeurs-uniques`, `np-unique` | Valeurs distinctes, triées (numpy.unique). |
| `unique_counts "Valeurs" "Effectifs" "Tableau"` | `compter-uniques`, `np-unique-counts` | Valeurs distinctes triées et nombre d'occurrences de chacune (numpy.unique(return_counts=True)). |
| `searchsorted "Résultat" "Trié" "valeurs" [side=left]` | `chercher-trie`, `np-searchsorted` | Position où insérer chaque valeur pour garder le vecteur trié ; side=right place après les égaux. |
| `isin "Résultat" "Tableau" "ensemble"` | `est-dans`, `np-isin` | 1 pour chaque élément présent dans l'ensemble (numpy.isin). |
| `union1d "Résultat" "A" "B"` | `union-tableaux`, `np-union1d` | Union triée sans doublon. |
| `intersect1d "Résultat" "A" "B"` | `intersection-tableaux`, `np-intersect1d` | Valeurs communes, triées sans doublon. |
| `setdiff1d "Résultat" "A" "B"` | `difference-tableaux`, `np-setdiff1d` | Valeurs de A absentes de B, triées sans doublon. |
| `bincount "Résultat" "Tableau" [minlength=n]` | `compter-entiers`, `np-bincount` | Nombre d'occurrences de chaque entier 0, 1, 2… (numpy.bincount). |
| `histogram "Effectifs" "Bornes" "Tableau" classes [min max]` | `histogramme`, `np-histogram` | Histogramme : effectifs par classe et bornes des classes ; plage = min..max des données par défaut (numpy.histogram). |

## Algèbre linéaire (19)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `dot "Résultat" "A" "B"` | `produit-point`, `np-dot` | Produit scalaire (vecteurs) ou matriciel (matrices) (numpy.dot). |
| `matmul "Résultat" "A" "B"` | `produit-matriciel`, `np-matmul` | Produit matriciel A @ B, avec diffusion des dimensions de tête (numpy.matmul). |
| `inner "Résultat" "A" "B"` | `produit-interne`, `np-inner` | Produit interne sur le dernier axe (numpy.inner). |
| `outer "Résultat" "A" "B"` | `produit-externe`, `np-outer` | Produit externe de deux vecteurs : matrice des A[i]·B[j] (numpy.outer). |
| `cross "Résultat" "A" "B"` | `produit-croise`, `np-cross` | Produit vectoriel de vecteurs à 3 composantes (numpy.cross). |
| `kron "Résultat" "A" "B"` | `produit-kronecker`, `np-kron` | Produit de Kronecker (vecteurs et matrices) (numpy.kron). |
| `trace "Résultat" "Tableau" [k=d]` | `trace-matrice`, `np-trace` | Somme de la diagonale d (numpy.trace). |
| `det "Résultat" "Tableau"` | `determinant`, `np-det` | Déterminant d'une matrice carrée (numpy.linalg.det). |
| `inv "Résultat" "Tableau"` | `inverse`, `np-inv` | Inverse d'une matrice carrée ; erreur si elle est singulière (numpy.linalg.inv). |
| `solve "Résultat" "A" "B"` | `resoudre-systeme`, `np-solve` | Résout A·x = B (B vecteur ou matrice) (numpy.linalg.solve). |
| `matrix_power "Résultat" "Tableau" n` | `puissance-matrice`, `np-matrix-power` | Puissance entière d'une matrice carrée ; n négatif utilise l'inverse (-1024 à 1024). |
| `matrix_rank "Résultat" "Tableau"` | `rang-matrice`, `np-matrix-rank` | Rang d'une matrice (par valeurs singulières, comme NumPy). |
| `norm "Résultat" "Tableau" [ord=x] [axis=n]` | `norme`, `np-norm` | Norme : euclidienne/Frobenius par défaut ; ord = 1, 2, inf, -inf, 0, p, fro, nuc ; avec axis, norme de chaque vecteur (numpy.linalg.norm). |
| `cholesky "Résultat" "Tableau"` | `decomposition-cholesky`, `np-cholesky` | Facteur triangulaire inférieur L tel que A = L·Lᵀ (matrice symétrique définie positive). |
| `qr "Q" "R" "Tableau"` | `decomposition-qr`, `np-qr` | Décomposition A = Q·R (mode réduit : Q m×k, R k×n ; mêmes signes que LAPACK). |
| `eigh "Valeurs" "Vecteurs" "Tableau"` | `valeurs-propres`, `np-eigh` | Valeurs propres (croissantes) et vecteurs propres (en colonnes) d'une matrice symétrique ; le signe des vecteurs est arbitraire. |
| `svd "U" "S" "Vt" "Tableau"` | `valeurs-singulieres`, `np-svd` | Décomposition en valeurs singulières réduite : A = U·diag(S)·Vt, S décroissantes (numpy.linalg.svd, full_matrices=False). |
| `pinv "Résultat" "Tableau"` | `pseudo-inverse`, `np-pinv` | Pseudo-inverse de Moore-Penrose (numpy.linalg.pinv). |
| `lstsq "Résultat" "A" "B"` | `moindres-carres`, `np-lstsq` | Solution x de A·x ≈ B au sens des moindres carrés (numpy.linalg.lstsq, solution seule). |

## Polynômes et analyse numérique (6)

| Syntaxe | Noms | Rôle |
|---|---|---|
| `polyfit "Résultat" "x" "y" degré` | `ajuster-polynome`, `np-polyfit` | Coefficients du polynôme de degré donné qui approche (x, y) au sens des moindres carrés, puissance la plus haute en premier. |
| `polyval "Résultat" "coefficients" "x"` | `evaluer-polynome`, `np-polyval` | Valeur du polynôme (coefficients, puissance la plus haute en premier) en chaque x. |
| `interp "Résultat" "x" "xp" "fp"` | `interpoler-np`, `np-interp` | Interpolation linéaire de la courbe (xp croissant, fp) aux abscisses x ; constante hors de xp (numpy.interp). |
| `trapezoid "Résultat" "y" ["x"] [dx=h]` | `trapz`, `integrer-trapezes`, `np-trapezoid` | Intégrale par la méthode des trapèzes (pas dx = 1 par défaut, ou abscisses x). |
| `gradient "Résultat" "f" [pas]` | `derivee-numerique`, `np-gradient` | Dérivée numérique d'un vecteur (différences centrées, bords d'ordre 1) (numpy.gradient). |
| `convolve "Résultat" "a" "v" [mode=full]` | `convoluer`, `np-convolve` | Convolution discrète de deux vecteurs ; mode = full, same ou valid (numpy.convolve). |

## Limites

- Réels en double précision uniquement : pas de complexes, d'entiers de taille fixe, de dtype ni de tableaux structurés.
- Algèbre linéaire sur matrices **2D** (pas de lots empilés, sauf `matmul` et `dot`) ; `eigh` = matrices symétriques (valeurs propres générales/complexes non fournies) ; `svd` en mode réduit ; le signe des vecteurs propres/singuliers est arbitraire, comme dans NumPy.
- `argsort` est toujours stable ; `histogram` ne fournit que les effectifs et les bornes ; `cov`/`corrcoef` : une variable par ligne.
- Les commandes fonctionnent dans l'aperçu du Studio ; le port Dart de l'application Flutter n'est pas fait (voir RELEASE_NOTES_numlib.md).
