# BERKIOS GRAPHIC v0.5.30

## BERKIOS CODE — compilateur v0.1 (nouveau, dossier `compiler/`)

Un langage déclaratif en langage naturel, multilingue, qui compile vers le projet JSON du Studio.

- **Un fichier = une seule langue.** Français et anglais au départ ; un mot-clé d’une autre langue est refusé avec un message explicite.
- **Langue de programmation** : `berkios --lg --fr` la configure, `berkios -m --lg --en` la change. Sans `-m`, un changement est refusé pour éviter les accidents.
- **Commandes** : `nouveau`, `valider`, `compiler`, `traduire` (aussi `new`, `validate`, `compile`, `translate`).
- **Même programme, même résultat** : un fichier écrit en français ou en anglais produit exactement le même JSON (testé).
- **Intégration** : le JSON compilé est accepté par le Studio (`parseProject`) et par le Bridge, qui génère le projet Flutter multi-interface (testé : les textes et interfaces du `.bk` se retrouvent dans `lib/main.dart`).
- **Essai** : `cd compiler`, `npm link`, puis `berkios --lg --fr` et `berkios nouveau main.bk`. Sous Windows sans `npm link` : `compiler\berkios.cmd`. Exemples dans `compiler/examples/`.

## Limites de la v0.1

- `règle` et `commande` (applications en ligne de commande) sont reconnus mais refusés (« pas encore pris en charge »).
- Excel : liaison de cellules uniquement. Le mode pilote (macros VBA, import `.xlsm`) n’est pas implémenté.
- Un seul événement (clic) et une seule action par bouton, car le schéma 1.2 n’en connaît pas davantage.
- `traduire` ne conserve pas les commentaires.
- Le titre d’interface et les colonnes de tableau sont conservés dans le champ `x-berkios` du JSON ; le Studio les ignore pour l’instant.

## Point à corriger dans le Studio (non modifié ici)

La validation de `appVersion` dans `studio/src/model/project.ts` utilise des antislash doublés dans son expression régulière : elle ne correspond jamais et la version est toujours remplacée par « 1.0.0 ».

## Validation

- Tests automatisés : compilateur 26/26, Bridge 9/9, Studio 86/86.
- **Non validé dans cet environnement :** `flutter analyze`, `flutter build` et l’exécution réelle de l’application générée (Flutter n’est pas installé ici). Les tests du compilateur n’ont pas été exécutés sous Windows ; les chemins de fichiers ont été écrits pour être portables.
