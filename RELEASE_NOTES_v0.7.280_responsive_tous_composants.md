# BERKIOS GRAPHIC v0.7.280 — Responsive : tous les composants

Suite de la v0.7.274 (groupe 1 « Entrées & formulaires »). Le principe est identique pour tous les autres composants : **chaque composant réagit à la largeur de son propre cadre** (container query `wc`), pas à celle de la fenêtre. Le même composant se comporte donc de la même façon dans une page, un panneau, une grille ou un onglet.

## Mécanisme
- `.widget` devient un conteneur de requêtes (`container-name: wc`). Les champs du groupe 1 gardent `wf` et reçoivent aussi `wc` (`container-name: wf wc`).
- Paliers : **large ≥ 420 px**, **compact ≤ 260 px**, **étroit ≤ 180 px**, **minuscule ≤ 110 px**, plus un palier à 360 px pour les onglets verticaux.
- Les réglages explicites de l'utilisateur (police, marges, couleurs : style en ligne) restent prioritaires.

## Comportement par composant
| Composant | Avant | Maintenant |
|---|---|---|
| Libellé | texte coupé sur une ligne | ≤ 260 px : 2 lignes puis « … » |
| Case à cocher / interrupteur | texte coupé | ≤ 260 px : 2 lignes puis « … » ; case 20 px au toucher |
| Boutons radio | options sur une ligne, coupées (jusqu'à 172 px cachés) | retour à la ligne, puis colonne unique ≤ 260 px, défilement si besoin |
| Curseur | **glissière invisible** (avalée par l'ellipse du libellé) | libellé + glissière ; empilés ≤ 180 px |
| KPI | valeur à taille fixe, débordait à 90 px | taille fluide (`cqi`, 14–34 px), libellés réduits |
| Graphique | valeurs et mois illisibles quand les barres se serrent | libellé de type masqué ≤ 260 px, valeurs et mois masqués ≤ 180 px |
| Onglets verticaux | **rendus en colonne à toute largeur** (la règle `.t-panel .w-tabs` écrasait `.w-tabs-vertical`) | vrais onglets latéraux ≥ 360 px ; bande défilante au-dessus du contenu en dessous |
| Navigation | éléments coupés | ≤ 260 px : bande défilante horizontale |
| Calculatrice | touches écrasées | marges et écran réduits ≤ 260 px ; expression masquée ≤ 180 px |
| Boîte de dialogue | boutons hors cadre | les boutons passent à la ligne et s'étirent |
| Bouton à icône | texte tronqué | ≤ 110 px : l'icône seule, texte conservé pour les lecteurs d'écran |
| Sélecteur de couleur, fichiers, capture, tableau (barre de recherche / pagination), progression | débordements | wrap, `max-width: 100%`, texte de progression masqué ≤ 110 px |

## Moteur d'ancrage (`responsive.ts`)
- `resolveRect` : sur une fenêtre **plus étroite que le canevas**, un composant ne dépasse plus jamais à droite (il se rétrécit puis se recale). Fenêtre identique ou plus large : comportement inchangé.
- `placementStyle` (mode flex) : `max-width:100%` sur les composants à largeur fixe.

## Flutter généré (`bridge/generator.mjs`)
- Onglets verticaux : sous 360 px de large, la liste passe au-dessus du contenu (`LayoutBuilder`) au lieu d'une colonne fixe de 140 px.
- Dialogue « Modifier l'enregistrement » : largeur bornée par l'écran (240–440 px) au lieu de 440 px fixes.

## Vérifications
- **Chromium (Playwright)** : page de test reprenant le balisage réel de 13 composants, rendue à 5 largeurs (90, 150, 240, 340, 520 px), ancien CSS contre nouveau. Cas de débordement/troncature : **9 → 2** (les 2 restants : 4 px et 8 px à 90 px de large).
- Studio : **988/1001** (12 nouveaux tests dans `responsive-components-all.test.ts`). Les **13 échecs sont les mêmes** qu'avant (976/989).
- Générateur : 46/46. Bridge complet : 266/270, mêmes 4 échecs que sur l'archive d'origine.

## Limites (à connaître)
- Le **Studio n'a pas été lancé** (`vite` et `node_modules` absents, pas de réseau) : le contrôle visuel porte sur une page de test qui reprend le balisage de `widgetHtml`, pas sur le Studio lui-même. `tsc` n'a pas pu être exécuté sur tout le projet (types de `vite` absents) ; aucune erreur dans `responsive.ts`.
- **Dart non compilé** (pas de SDK Flutter) : les deux modifications Flutter sont à valider par un `flutter build`.
- Le **mode absolu** n'a pas de réorganisation automatique : sur mobile, un composant ne déborde plus mais des composants peuvent se chevaucher. Pour un vrai empilement, utiliser la disposition flex ou grille.
- Tableau, composants Excel/feuilles et capture : seuls les débordements sont traités ; pas de redessin complet.
