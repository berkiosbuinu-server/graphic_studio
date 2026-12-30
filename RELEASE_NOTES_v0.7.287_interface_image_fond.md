# BERKIOS GRAPHIC v0.7.287 — Image d'arrière-plan des interfaces et accueil « Mode Excel »

## 1. Image d'arrière-plan d'une interface (panneau Propriétés → Interface → « IMAGE D'ARRIÈRE-PLAN »)
- **Choisir / changer / retirer** l'image (PNG, JPEG, GIF, WebP, BMP ; réduite automatiquement si elle est très grande). Propre à chaque interface.
- **Mode de taille** : Remplir (recadrer, `cover`) · Ajuster (image entière, `zoom`) · Étirer (`stretch`) · Taille réelle (`clip`).
- **Alignement** : grille 3 × 3 (haut/centre/bas × gauche/centre/droite).
- **Répéter** (mosaïque).
- **Opacité** 0–100 % (curseur + champ numérique) : la couleur d'arrière-plan reste pleine derrière l'image ; à 100 % le rendu est identique à avant.
- Rendu : canevas du Studio (calque `::before` sous les composants quand l'opacité < 100), **application Flutter** (`DecorationImage` + modulation alpha, mode `cover` ajouté) et **site web** (calque fixe `.site-bg`, image écrite en asset) — le moteur Site ignorait jusqu'ici l'image de fond.
- Fichier projet : `canvas.backgroundImage / backgroundSize (cover|zoom|stretch|clip) / backgroundPosition / backgroundRepeat / backgroundOpacity` ; les projets existants (images de UserForm importées) se relisent sans changement.

## 2. Accueil : « Application avec Excel »
Comme pour l'application autonome, le choix ouvre d'abord **Paramètres du projet** (logo, nom, version, description, auteur, langue — et en mode Excel, sans plateformes ni dossier desktop). Le bouton « Continuer vers Excel » crée le projet puis ouvre la connexion au classeur.

## Fichiers
`studio/src/model/project.ts`, `studio/src/main.ts`, `studio/src/style.css`, `bridge/generator.mjs` (gabarit Dart `_canvasImage`), `bridge/engines/site/index.mjs`.

## Vérifications
- Nouveaux tests : `studio/tests/interface-background.test.ts` (5), `bridge/tests/engine-site.test.mjs` (+1), `bridge/tests/canvas-background-dart.test.mjs` (1) — tous réussis ; `tsc --noEmit` sans erreur nouvelle.
- Suites complètes : mêmes échecs qu'avant (Studio 11, Bridge 5, Excel Engine 8) — aucun nouveau.
- Non testé : rendu visuel dans un navigateur/Flutter (aucun SDK Dart ici), glisser du curseur d'opacité à la souris.
