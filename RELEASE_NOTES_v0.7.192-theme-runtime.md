# BERKIOS GRAPHIC v0.7.192 — application des jetons de design

## Runtime Web (aperçu du Studio)
- Le thème du projet est désormais appliqué au fond de la scène en mode aperçu.
- Les couleurs par défaut des boutons, panneaux, champs, tableaux, graphiques et autres composants compatibles reprennent les jetons du thème.
- Les couleurs personnalisées des composants sont conservées ; seules les couleurs reconnues comme valeurs par défaut sont remplacées.
- Le mode clair/sombre/automatique sélectionne la palette appropriée.

## Générateur Flutter
- Le thème est inclus dans la configuration embarquée du projet généré.
- Le générateur produit désormais `ThemeData` clair et sombre, un `ColorScheme` basé sur les jetons et un `ThemeMode` correspondant au réglage du projet.
- Les couleurs invalides ou absentes retombent sur la palette BERKIOS par défaut pour préserver la compatibilité.

## Vérifications
- `studio`: `npm run typecheck` réussi.
- `studio`: `npm test` — 903 tests réussis.
- `bridge`: `node --test bridge/tests/generator.test.mjs` — 35 tests réussis, dont le nouveau test de thème Flutter.
- Le build Vite reste indisponible dans cet environnement car le paquet local `vite` n’est pas installé.

## Limites
- Les styles explicitement définis sur les composants restent prioritaires. Les widgets natifs Flutter personnalisés avec des couleurs codées en dur ne sont pas tous recolorés automatiquement par le thème global.
