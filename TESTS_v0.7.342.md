# Vérification v0.7.342

## Suite Bridge complète
`NODE_OPTIONS=--experimental-strip-types node --test bridge/tests/*.test.mjs` : 408 tests, 404 réussis, 0 échec, 4 ignorés
(v0.7.341 : 397 / 393 / 0 / 4 ; +10 tests du moteur de site pour le TextArea, +1 test Flutter du patch).

## Site web — TextArea
`node --experimental-strip-types --test bridge/tests/engine-site-textarea.test.mjs` : 10 / 10
(publication, panneau non conteneur, mise en page du Studio, repli sans JavaScript, contenu piégé, anciens projets, absence de script superflu,
script valide et autonome, fichier généré à jour, exécution dans un DOM minimal).
Moteur de site existant : `engine-site.test.mjs` 24 / 24, `engine-site-datepicker.test.mjs` 7 / 7.

## Studio
`studio/tests/textarea.test.ts` : 13 / 13.
Les 8 échecs restants de la suite Studio (action-navigation-defaults, catalog-accordion, client-server-start, dialogs-cross-platform,
excel-interfaces, interface-background, interface-code, package-registry-ui) sont **identiques à ceux de la v0.7.341** (comparés fichier par fichier sur l'archive d'origine).

## Générateurs
`generate-site-datatable.mjs --check`, `generate-site-datepicker.mjs --check`, `generate-site-textarea.mjs --check` : à jour.

## Non vérifié ici
`npm run build` / `tsc --noEmit` du Studio (dépendances npm absentes de l'environnement, réseau désactivé), `flutter analyze`,
rendu réel de `textarea.js` dans un navigateur (seulement validé par syntaxe et par exécution dans un DOM simulé), Windows / Tauri.
