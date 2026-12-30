# BERKIOS GRAPHIC — Catégorie « Matrices & vecteurs » (31 commandes BERKIOS CODE)

## Ce qui est ajouté
- `studio/src/model/matrix-engine.ts` : moteur pur (sans DOM, sans eval, sans dépendance) : lecture/écriture de matrices et de vecteurs, élimination de Gauss à pivot partiel (déterminant, inverse, rang, forme échelonnée réduite, résolution de système), puissances par exponentiation rapide, produit scalaire/vectoriel, normes, angle, projection.
- 31 commandes, catégorie « Matrices & vecteurs », alias français et anglais. Le catalogue passe de 558 à **589 commandes**.

| Famille | Nb | Commandes |
|---|---|---|
| Construction | 4 | `matrice-identite` `matrice-nulle` `matrice-diagonale` `matrice-dimensions` |
| Opérations | 7 | `matrice-transposee` `matrice-somme` `matrice-difference` `matrice-produit` `matrice-echelle` `matrice-puissance` `matrice-trace` |
| Algèbre linéaire | 5 | `matrice-determinant` `matrice-inverse` `matrice-rang` `matrice-echelonnee` `matrice-resoudre` |
| Éléments et propriétés | 5 | `matrice-ligne` `matrice-colonne` `matrice-element` `matrice-definir-element` `matrice-est` |
| Vecteurs | 10 | `vecteur-somme` `vecteur-difference` `vecteur-echelle` `vecteur-produit-scalaire` `vecteur-produit-vectoriel` `vecteur-norme` `vecteur-normaliser` `vecteur-angle` `vecteur-projection` `vecteur-distance` |

## Format
- Matrice : `"1, 2; 3, 4"` (valeurs séparées par des virgules ou des espaces, lignes par `;` ou un retour à la ligne). Vecteur : `"1, 2, 3"` (une colonne `"1; 2; 3"` est aussi lue).
- Décimaux avec le **point** (la virgule sépare les valeurs). Lignes et colonnes numérotées **à partir de 1**.
- Sorties à 12 chiffres significatifs ; les valeurs qui ne sont que du bruit flottant devant la plus grande valeur (< 1e-12 relatif) s'écrivent `0`.
- Les arguments peuvent être des composants, des variables `$x` ou des textes littéraux.
- Limites : 200 lignes ou colonnes, 10 000 valeurs au plus.

```text
quand clic
  set "$A" "2, 1; 1, 3"
  matrice-determinant "$d" "$A"
  matrice-resoudre "$x" "$A" "3, 5"
  matrice-inverse "$inv" "$A"
  vecteur-angle "$deg" "1, 0" "1, 1"
```

## Vérification
- `studio/tests/matrix-commands.test.ts` (10 tests) : valeurs connues (déterminant, inverse, Fibonacci par `[[1,1],[1,0]]^10`, système 2×2, Gram), erreurs, FR et EN, exécution des 31 commandes.
- `component-script-commands.test.ts` : compteurs 558 → 589 et nouvelle catégorie ; `formation/08-cent-nouvelles-commandes.md` régénérée (`scripts/generate-commands-doc.mjs` connaît la catégorie).
- Suite Studio : 1194 réussis ; les 11 échecs sont les mêmes que sur l'archive d'origine (mesuré sur une copie intacte).

## Limites explicites
- **Port Dart non fait** : comme pour Randomy et Chemins, les commandes fonctionnent dans l'aperçu du Studio mais pas encore dans l'application Flutter générée (`scripts/generate-dart-script-tables.mjs` non régénéré).
- Calcul en virgule flottante double précision : pas de calcul exact (fractions) ; un déterminant ou un rang de matrice très mal conditionnée peut être arrondi.
- Pas de valeurs propres, décomposition LU/QR/SVD ni matrices complexes.
- `tsc --noEmit` et le build Vite n'ont pas pu être lancés (dépendances non installées) : vérifié par les tests uniquement.
