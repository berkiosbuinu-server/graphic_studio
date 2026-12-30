# Icônes SVG de la boîte à outils et de la Bibliothèque de composants

## Ce qui change
- **Un pictogramme SVG dédié pour chacun des 339 composants** du catalogue (champs, tableaux, graphiques, conteneurs,
  actions, Excel, IA/capture, site web…). Avant : une dizaine d'icônes génériques choisies par expressions régulières.
- **Nouveau module `studio/src/component-icons.ts`** : ~170 dessins sur grille 24 × 24, trait `currentColor` (suit le thème
  clair/sombre), même grammaire que `ribbon-icons.ts` dont il réutilise les formes. Aucune couleur codée en dur.
- **Palette flottante (boîte à outils)** : poignée, icône boîte à outils, bouton Réduire et bouton de restauration passent en
  SVG (plus de `⠿`, `×`, `▦`). Les outils sont regroupés par catégorie, séparés par un filet portant l'icône de la catégorie
  (info-bulle = nom de la catégorie ; pas de libellé permanent).
- **Bibliothèque** : icônes de catégories pour les 12+ catégories (avant : 3), `+` / `−` des groupes en SVG, boutons
  « Charger extensions » / « Installer un paquet signé » avec pictogramme.
- **Panneau Propriétés** : le type du composant affiche son SVG (plus d'emoji). Table `ICONS` d'emoji supprimée.
- Un composant inconnu (extension externe, ajout futur) retombe sur son type natif, puis des mots-clés, puis l'icône de sa
  catégorie — jamais sur un glyphe texte.

## Corrections au passage (tests du catalogue)
- Emoji hérité en double : `data.datatable.moderne` (🗂️ = `layout.tabscontainer`) et `excel.cell.grid` (▦ = `data.excel.tableau.cellules`).
- Descriptions dépassant 120 caractères : `data.excel.tableau.cellules`, `data.datatable.moderne`.

## Tests
- `tests/component-icons.test.ts` (9 tests) : couverture des 339 ids, aucune ligne orpheline, SVG bien formés sans couleur
  codée en dur, ≥ 70 % d'icônes distinctes par catégorie, replis, catégories.
- Suite complète : 1588 / 1600. Les 12 échecs restants existaient déjà dans l'archive d'origine (impression native, `window.prompt`,
  version du projet, exemples…) et sont étrangers aux icônes.

## Fichiers
`studio/src/component-icons.ts` (nouveau) · `studio/src/main.ts` · `studio/src/ribbon-icons.ts` (export `rbShape`) ·
`studio/src/style.css` · `studio/src/model/component-catalog.ts` · `studio/tests/component-icons.test.ts` (nouveau)
