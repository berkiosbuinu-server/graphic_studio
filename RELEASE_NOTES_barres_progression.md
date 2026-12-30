# Styles de barre de progression

Le composant **Barre de progression** (`layout.linearprogress`, `display.progress.bar`) accepte désormais un **style**. Le script reste inchangé : `set "barre" "60"` met à jour n'importe quel style.

| Style (`progressStyle`) | Rendu | Mode indéterminé |
|---|---|---|
| `linear` (défaut) | barre classique arrondie | glisse |
| `striped` | barre à rayures obliques animées | rayures + glisse |
| `playstore` | **serpent Play Store (barre)** : tête qui s'étire, queue qui la rattrape | deux serpents qui se poursuivent |
| `segments` | blocs (2–50) qui s'allument | balayage lumineux |
| `dots` | points (2–50) | points qui rebondissent |
| `steps` | étapes numérotées : validées ✓, en cours, à venir | étape 1 pulsante |
| `battery` | pile ; rouge < 20 %, orange < 50 %, verte ensuite | charge en boucle ⚡ |
| `circular` | anneau, pourcentage au centre | arc qui tourne |
| `snake` | **serpent Play Store (anneau)** : l'arc grandit et rétrécit en tournant | idem |
| `clock` | **horloge** : 12 graduations, secteur qui grandit, aiguille | aiguille qui tourne |
| `gauge` | demi-cadran à aiguille (compteur) | aiguille qui balaye |
| `wave` | récipient rond rempli d'un liquide ondulant | niveau 50 % qui ondule |

- Nouveaux champs : `progressStyle`, `progressColor` (`#rrggbb`, sinon dégradé bleu → vert, ou couleur du niveau pour la batterie), `progressCount` (segments, points, étapes ; 2–50).
- Studio : section « Barre de progression » des propriétés (style, nombre, couleurs automatiques/choisie, indéterminée, pourcentage). Choisir un style rond agrandit le composant si besoin.
- Les composants du catalogue **Indicateur de chargement circulaire** et **Jauge de performance semi-circulaire** sont maintenant *prêts* : ce sont des barres de progression pré-réglées sur `circular` / `gauge` (le style reste modifiable).
- Moteur pur : `studio/src/model/progress-styles.ts` (HTML/SVG, CSS `pg-*` dans `style.css`). Flutter : `bridge/runtime/berkios_progress.dart` (CustomPainter, mêmes identifiants), copié dans `lib/` et utilisé par le générateur.
- Application d'exemple : `examples/application/progression/` — voir son README.
- Tests : `studio/tests/progress-styles.test.ts` (11), `studio/tests/example-progression.test.ts` (5), `bridge/tests/flutter-progress.test.mjs` (2). Le test `data-components` lit maintenant le mode indéterminé dans le moteur de styles.

## Limites (non masquées)
- **Export site web** : le moteur de site ne dessine pas la barre de progression (comportement antérieur, inchangé) ; les nouveaux styles n'y sont pas portés.
- **Flutter** : le code Dart n'a pas été compilé ni lancé (pas de SDK) ; seuls des contrôles structurels sont faits. Lancer `flutter analyze` puis tester sur appareil ; les animations Dart (vagues, serpent, rayures) sont des approximations du rendu CSS.
- Le Studio complet n'a pas été lancé : le rendu HTML/CSS a été vérifié dans Chromium sur une page de test, et les scripts de l'exemple par simulation, pas dans le Studio ouvert.
- Suites complètes : 10 échecs Studio et 5 Bridge existaient déjà avant ce changement (aucun nouveau).
- Pas de commande de script pour changer le style ou le mode indéterminé en cours d'exécution (seule la valeur est pilotable) ; l'exemple superpose donc deux composants et les affiche/masque.
