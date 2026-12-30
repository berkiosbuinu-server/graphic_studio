# BERKIOS GRAPHIC — Navigation & menus : les 7 composants sont prêts

## Composants (catégorie « Navigation & menus »)
| Composant | Avant | Maintenant |
|---|---|---|
| Interface précédente / suivante | prêt | prêt (inchangé) |
| Fil d’Ariane | aperçu | **prêt** — `<nav>` « Fil d’Ariane », chemin issu de l’historique |
| Barre de navigation latérale | aperçu | **prêt** — éléments configurables (`Libellé\|@interface`) |
| Barre d’onglets | aperçu | **prêt** — rôles ARIA `tablist`/`tab`, flèches/Début/Fin au clavier, onglets configurables dans Propriétés |
| Menu contextuel | aperçu | **prêt** — zone dédiée en aperçu, clic droit, touche Menu ou Maj+F10 |
| Pagination | aperçu (aucune implémentation) | **prêt** — nouvelle implémentation |

## Pagination
- Pages numérotées avec « … », boutons précédent/suivant désactivés aux extrémités, page active `aria-current="page"`.
- Propriétés : nombre de pages (1–9999), page initiale, **tableau piloté** (un tableau avec « Activer la pagination »).
- Le clic déclenche l’événement `change` ; un script lit la page courante avec la valeur du composant.
- Nouveaux champs de projet : `pageCount`, `pageCurrent`, `pageTargetId` (validés et bornés à la lecture).

## Validation
- `studio/tests/navigation-menus-ready.test.ts` (9 tests), `studio/tests/example-navigation.test.ts` (7), `bridge/tests/navigation-menus.test.mjs` (9).
- Suite Studio : 1486 tests, 1476 réussis ; Bridge : 342 tests, 335 réussis. Les 15 échecs (10 + 5) sont **exactement les mêmes** que sur l'archive « barres_progression » non modifiée (non liés).
- `tsc --noEmit` : aucune erreur nouvelle (seules les erreurs d'environnement liées à l'absence de `vite` subsistent).
- Contrôle en navigateur (Chromium) du site exporté de l'exemple : pagination 8 lignes/page, onglet courant, fil d'Ariane, historique, clic droit.

## Exports (Bridge)
- **Flutter** (`bridge/generator.mjs`) : historique d'interfaces (`_visitInterface`, `_historyGo`) branché sur ◀ Précédent / Suivant ▶ et sur toutes les navigations ; `_buildNavigation` rend onglets, barre latérale, fil d'Ariane (chemin réellement parcouru), menu contextuel (clic droit / appui long, cibles `@interface`, `#composant`, lien externe) et pagination (pilote la page du tableau lié, déclenche `change`). Champs `pageCount`, `pageCurrent`, `pageTargetId` transmis au runtime.
- **Site web** (`bridge/engines/site/index.mjs`) : onglets / barre latérale / fil d'Ariane en `<nav>` avec liens et `aria-current` ; menu contextuel en `<details>` (clic droit via `nav.js`) ; pagination et ◀ / ▶ par `nav.js` (progressif : sans JavaScript la page reste complète). Avertissement `menu-action` pour les options sans cible exportable.
- **Fil d'Ariane du site = pages réellement visitées** : `nav.js` mémorise le parcours (sessionStorage), tronque le chemin au retour sur une page déjà visitée ; sans JavaScript, repli « Accueil › page courante ».
- **Actions exportées sur le site** : boutons à script (`set`, `afficher`, `masquer`, `basculer`, `aller` avec valeurs littérales), actions `show-widget` / `hide-widget` / `toggle-widget` / `close-interface`, options de menu `#composant`. Chaque composant du site porte `data-wid` ; les labels vides ciblés par `set` et les composants masqués au départ mais révélables sont conservés. Avertissement `script-partial` pour les lignes non exportables.
- **Flutter : liens externes sur mobile** via `url_launcher` (^6.3.1, nouvelle dépendance du pubspec généré), protocoles http/https/mailto/tel uniquement.
- Berkios Engine et moteur natif : lecteur du Studio, donc identiques à l'aperçu.

## Application d'exemple
`examples/application/navigation/` — « Atelier de navigation », 5 interfaces. Voir son README.

## Limites connues
- Code Dart ajouté sans SDK Flutter (contrôle de structure du projet seulement) : lancer `flutter pub get` puis `flutter analyze`.
- Site : seules les commandes `set`, `afficher`, `masquer`, `basculer`, `aller` avec valeurs littérales sont exportées ; le reste est signalé. Le fil d'Ariane est propre à l'onglet du navigateur.
