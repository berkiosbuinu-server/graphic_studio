# BERKIOS GRAPHIC — Phase A5 : typographie, espacement et états

## Ajouts
- Extension du modèle `designTheme` avec les jetons de typographie (`fontFamily`, `baseSize`, `headingScale`, `lineHeight`).
- Extension des jetons d'espacement et de composants (`unit`, `radius`, `controlHeight`).
- Extension des états interactifs (`hover`, `disabledOpacity`, `focusWidth`).
- Normalisation défensive des nouveaux champs : bornes numériques, valeurs par défaut et validation de la police/couleur de survol. Les anciens projets sans ces propriétés restent compatibles.
- Ajout dans le panneau « Thème de l’application » de contrôles pour la police, la taille de base, l’interligne, l’unité d’espacement, l’arrondi et la hauteur des contrôles.
- Application des jetons à l’aperçu Web : variables CSS, typographie, arrondis, focus visible, survol et état désactivé.
- Propagation des jetons au thème Flutter : famille/taille de police, style de titre, hauteur de ligne, arrondis, tailles/espacements des contrôles, focus, survol et couleur désactivée.
- Ajout de tests de normalisation et de propagation des nouveaux jetons.

## Vérifications
- `npm run typecheck` dans `studio` : réussi.
- Tests Studio : 905 réussis.
- `node --check bridge/generator.mjs` : réussi.
- `node --experimental-strip-types --test bridge/tests/*.test.mjs` : 211 réussis.
- La compilation native Flutter et le build Vite n’ont pas été exécutés dans cette phase ; les tests vérifient le typage TypeScript, les contrats et la structure du code généré.

## Limites
- Les composants qui imposent un style explicite dans leurs propriétés peuvent primer sur les jetons globaux.
- Les polices autres que celles déjà présentes sur la plateforme dépendent de leur disponibilité ou de l’ajout des ressources de police au projet.
