# BERKIOS GRAPHIC v0.7.124 — 100 nouvelles commandes

Le catalogue passe de 120 à **220 commandes étendues** (253 avec les 33 commandes historiques). Chaque commande a un nom français et un nom anglais, existe dans l'aperçu du Studio **et** dans l'interpréteur Dart des applications générées, et fonctionne sans JavaScript libre.

## Répartition
| Catégorie | Nouvelles | Commandes (nom français) |
|---|---|---|
| Texte | 22 | `remplir-droite` `centrer-texte` `repeter-texte` `phrase` `inverser-casse` `nettoyer-debut` `nettoyer-fin` `retirer-espaces` `sans-accents` `slug` `compter-mots` `compter-lignes` `derniere-position` `avant-texte` `apres-texte` `entre-textes` `supprimer-texte` `inserer-texte` `caractere-de` `code-caractere` `caractere-code` `initiales` |
| Nombres et calculs | 24 | `signe-nombre` `racine-cubique` `exponentielle` `logarithme-neperien` `logarithme` `sinus` `cosinus` `tangente` `hypotenuse` `ppcm` `fibonacci` `mediane` `ecart-type` `variance` `arrondir-a` `interpoler` `variation` `remise` `ajouter-taxe` `retirer-taxe` `interets-composes` `mensualite` `changer-base` `en-romain` |
| Listes | 16 | `liste-position` `liste-inserer` `liste-modifier` `liste-retirer-position` `liste-premier` `liste-dernier` `liste-extraire` `liste-prendre` `liste-sauter` `liste-moyenne` `liste-garder` `liste-ecarter` `liste-fusionner` `liste-commun` `liste-difference` `liste-compter` |
| Dates | 12 | `ajouter-annees` `debut-mois` `fin-mois` `debut-semaine` `jours-dans-mois` `numero-semaine` `jour-annee` `trimestre` `nom-mois` `ecart-mois` `ajouter-jours-ouvres` `prochain-jour` |
| Validation | 10 | `est-entier` `est-pair` `est-impair` `est-premier` `est-alphabetique` `est-telephone` `est-ip` `est-couleur-hexa` `est-bissextile` `est-week-end` |
| Couleurs (nouvelle catégorie) | 6 | `rgb-en-hexa` `hexa-en-rgb` `eclaircir-couleur` `assombrir-couleur` `melanger-couleurs` `couleur-lisible` |
| Logique | 5 | `inverser-booleen` `premier-non-vide` `comparer` `chercher-cle` `incrementer-modulo` |
| Encodage | 5 | `encoder-html` `decoder-html` `rot13` `somme-controle` (CRC-32) `cesar` |

La syntaxe exacte et le rôle de chacune figurent dans `formation/08-cent-nouvelles-commandes.md` (régénéré depuis le catalogue réel : `node scripts/generate-commands-doc.mjs`).

## Exemples
```text
quand clic
  $ttc = 0
  ajouter-taxe "$ttc" "Prix HT" 16
  mensualite "$mois" 10000 6 12
  slug "Titre" 
  ajouter-jours-ouvres "Échéance" 10
  numero-semaine "Échéance" "$semaine"
  couleur-lisible "Fond" "$texte"
```

## Conventions suivies
- Mêmes conventions que les commandes existantes : une commande « en place » modifie sa cible, les autres écrivent dans le dernier argument « Résultat ».
- Résultats numériques à 12 chiffres significatifs ; les montants (`remise`, `ajouter-taxe`, `retirer-taxe`, `interets-composes`, `mensualite`) sont arrondis à 2 décimales ; arrondi « moitié vers l'extérieur » identique en TypeScript et en Dart.
- Angles de `sinus`, `cosinus`, `tangente` en **degrés**. Semaines au sens **ISO** (lundi = premier jour). `sans-accents` couvre les lettres latines courantes (é, ç, œ, ß…).
- Limites de sécurité : `repeter-texte` 0–1000 répétitions, `fibonacci` n ≤ 78, `est-premier` ≤ 10¹², `ajouter-jours-ouvres` ≤ 10 000 jours, `changer-base` bases 2–36 et entiers sûrs (≤ 2⁵³−1).
- Les noms de ces commandes sont désormais réservés : une fonction BERKIOS CODE ne peut plus s'appeler `phrase`, `slug`, `variance`, `comparer`, etc. (l'analyse le signale).

## Vérification
- Studio : 842 tests réussis, 0 échec — dont `studio/tests/commands-v0-7-124.test.ts` (236 tests : 205 résultats attendus calculés à la main, 29 erreurs et 2 contrôles de couverture et de parité FR/EN).
- Bridge : 116 tests réussis, 0 échec ; le test de parité vérifie que les 253 identifiants existent dans l'interpréteur Dart, que les tables d'alias sont à jour et que le Dart généré est structurellement équilibré.
- `tsc --noEmit` : seules les deux erreurs d'import CSS de `main.ts` (déjà présentes) subsistent.

## Limites connues
- **Le code Dart n'a pas été compilé ni exécuté** : aucun SDK Dart/Flutter n'était disponible. Les 100 `case` Dart reprennent le TypeScript testé et passent les contrôles structurels, mais aucun test ne confirme encore, côté Dart, que les résultats sont identiques. À compiler et à essayer sur une machine avec Flutter avant diffusion (les cas de `commands-v0-7-124.test.ts` peuvent servir de référence).
- Écart possible hors cas courants entre Studio et Dart pour les règles de casse Unicode très particulières (`inverser-casse`, `phrase`) et pour les dates des années 0 à 99 (comportement de `Date.UTC` en JavaScript).
- `VERSION.txt` et les numéros de version des autres fichiers n'ont pas été modifiés (l'archive d'origine en contient déjà de discordants).
