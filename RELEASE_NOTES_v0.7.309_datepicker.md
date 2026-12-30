# v0.7.309 — Sélecteur de date moderne (DatePicker)

## Nouveau
- **Composant `datepicker`** : 5 styles (déroulant, calendrier intégré, bande de semaine, molettes, listes jour/mois/année), responsive, clavier et toucher, thème sombre, couleur d'accent. 5 entrées dans le catalogue, catégorie « Formulaires avancés » (« Sélecteur de date moderne — … »). L'ancien « Sélecteur de date » natif (`input` date) est inchangé.
- **23 commandes `dp-*`** (alias `datepicker-*`) : style, mode, options, limites, jours et dates désactivés, repères, choisir/effacer/lire, plage (`dp-plage`, `dp-debut`, `dp-fin`, `dp-duree`), déplacement, ouverture, état. Leçon `formation/08` régénérée (838 commandes).
- **Application d'exemple** `examples/application/dates/` : réservations et rendez-vous (les 5 styles, champs liés, plage avec nuits et total, âge, boîte à outils qui change le style par le code). Générée par `scripts/build-datepicker-example.mjs`.
- **Export site web** : sélecteurs actifs (`datepicker.js`, généré depuis le même moteur), version lisible sans JavaScript, événement `berkios:datechange`.
- Guide : `docs/DATEPICKER_v0.7.309.md`.

## Tests ajoutés (69)
`studio/tests/datepicker.test.ts` (43 : calcul de dates contre `Date`, formats, lecture de texte, limites, plage, clavier, molettes/listes, rendu des 5 styles, échappement HTML, événements, placement), `datepicker-commands.test.ts` (8), `example-datepicker.test.ts` (11, horloge figée), `bridge/tests/engine-site-datepicker.test.mjs` (7, dont exécution du script dans un DOM minimal). Mises à jour : `catalog.test.ts` (339 composants), `component-script-commands.test.ts` (838 commandes).

## Vérifié dans Chromium (export site web)
5 styles affichés, choix d'un jour, jour désactivé refusé avec message, Échap, saisie « demain », plage par raccourci, molette de souris, listes, bande, calendrier contenu dans l'écran à 375 px, aucune erreur console.

## À savoir (non masqué)
- **Le Studio n'a pas été lancé** (dépendances npm absentes, pas de réseau) : le câblage de `main.ts` est vérifié par `tsc` (sans erreur nouvelle) mais pas à l'écran. Il utilise `dpDispatch`, le même répartiteur que l'export site, testé dans le navigateur. À contrôler au premier lancement : inspecteur, calendrier déroulant au-dessus des autres composants, clic en dehors.
- **Flutter** : composant non pris en charge (rendu comme texte, avertissement explicite à la génération). Les tables d'alias de `bridge/runtime/berkios_script.dart` ont été régénérées (69 lignes `dp-*`, données seulement, requises par le test de synchronisation) : **aucune implémentation Dart** des commandes `dp-*`.
- **Base** : cette version est portée sur l'archive `BERKIOS_GRAPHIC_STUDIO_2026_v0_7_311_SOURCE` (qui compile). L'archive sans « SOURCE » n'est pas cohérente à l'état brut (`project.ts` sans l'édition `starter` ni `validation.mask` utilisées par `main.ts`) ; elle apporte en plus l'en-tête de site web à menu, absent de cette version.
- **Tests déjà en échec dans la base 0.7.311** (sans lien avec cette version, identiques avec et sans elle) : 13 tests du Studio (dont `catalog.test.ts` : description trop longue de `data.excel.tableau.cellules`, icône 🗂️ partagée par `layout.tabscontainer` et `data.datatable.moderne`) et 5 tests du bridge (dont la fraîcheur de `datatable.generated.mjs`). Avec cette version : Studio 1554 réussis / 13 échecs, bridge 366 réussis / 5 échecs ; aucune nouvelle défaillance.
- Comportement à connaître : en mode plage, `quand changement` a lieu à l'arrivée **et** au départ (utiliser `dp-etat`).
