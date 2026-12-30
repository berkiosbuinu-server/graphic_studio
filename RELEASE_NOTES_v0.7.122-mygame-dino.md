# BERKIOS GRAPHIC v0.7.122 — Bibliothèque MyGame, canevas de jeu et exemple Dino

## Ajouts
- **Composant « Canevas de jeu »** (`gamecanvas`, catalogue `content.game.canvas`) : surface de dessin 2D en double tampon, dans l'aperçu du Studio et dans l'application Flutter générée (`CustomPaint`).
- **7 commandes** (catégorie « Canevas de jeu ») : `canevas-effacer`, `canevas-rect`, `canevas-ligne`, `canevas-cercle`, `canevas-texte`, `canevas-sprite`, `canevas-afficher`. Le canevas peut être désigné par une variable (`canevas-rect "$ecran" …`).
- **Événement `quand touche-relachee <touche>`** (aussi `key-up`) pour détecter le relâchement d'une touche (se baisser, tir continu…).
- **Expressions plus riches** pour `evaluer` : variables `$x`, comparaisons (1/0), `&&`, `||`, `!`, `min(a;b)`, `max(a;b)`, `floor`, `ceil`, `round`, `sign`, `int`. Le comportement des expressions existantes est inchangé.
- **Bibliothèque `mygame` 1.0.0** (`libraries-repo/libraries/mygame.bkl`, 24 commandes fr/en) et sa fiche `libraries-repo/docs/mygame.md`.
- **Exemple 06 « Dino »** : clone du jeu du dinosaure de Chrome (`examples/bibliotheques/06-dino-chrome.berkios.json`, régénérable par `scripts/build-bibliotheque-mygame-example.mjs`).

## Fichiers modifiés
Studio : `component-script.ts`, `component-script-commands.ts`, `project.ts`, `component-catalog.ts`, `main.ts`. Bridge : `runtime/berkios_script.dart` (tables d'alias régénérées), `generator.mjs`. Tests : `studio/tests/library-mygame.test.ts`, `bridge/tests/game-canvas.test.mjs`, tests de catalogue et de parité mis à jour (120 commandes ajoutées, 153 au total).

## Vérification
- Studio : 604 tests réussis, 0 échec. Bridge : 115 réussis, 0 échec.
- La simulation `library-mygame.test.ts` charge l'exemple, joue 3000 images avec un robot (sauts, baisser, ptérodactyles, mort/rejeu, records, sons) sans aucune erreur de script.

## Limites connues
- **Le Dart n'a pas été compilé ni exécuté** (pas de SDK Flutter ici) : `flutter analyze` puis un essai du Dino sur Windows/Android sont nécessaires avant diffusion. Le contrôle est structurel (délimiteurs équilibrés, présence des méthodes d'hôte).
- Le rendu du canevas dans le navigateur du Studio n'a pas été essayé visuellement (pas de Vite ni de navigateur ici) ; la logique du jeu, elle, est testée par simulation.
- Les sprites (dinosaure, cactus, ptérodactyle) sont des pixel-arts dessinés à la main, proches mais pas identiques à ceux de Chrome.
- Cadence : 50 images/s (minuterie minimale 20 ms) ; la vitesse a été mise à l'échelle pour ressembler à celle de Chrome.
- `tsc --noEmit` signale seulement les deux imports CSS (Vite absent) ; `check-consistency.mjs` signale les écarts de numéros de version déjà présents dans l'archive.
