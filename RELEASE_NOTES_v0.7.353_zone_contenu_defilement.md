# v0.7.353 — Travailler au-delà de la fenêtre : zone de contenu défilante dans l'éditeur

## Problème
Avec le défilement (v0.7.352), l'aperçu et l'application laissaient le contenu dépasser la fenêtre, mais l'éditeur gardait un canevas de taille fixe : impossible de placer ou d'étirer un composant au-delà.

## Éditeur (quand « Activer le défilement de l'interface » est coché)
- La surface de travail s'agrandit dans le sens du défilement : zone de contenu + 240 px d'extension.
- Les composants se déplacent, s'étirent, se dupliquent, se collent et se déposent depuis la bibliothèque au-delà du cadre ; les flèches du clavier aussi.
- La zone de contenu suit les composants (elle s'arrête au plus éloigné). Elle rétrécit si on les ramène.
- Près du bord de la zone de travail, un glissement la fait défiler seul ; la molette reste utilisable pendant le glissement.
- Repères : cadre pointillé « Fenêtre visible », lignes « Écran 2, 3… », « Fin du contenu », zone d'extension hachurée. La barre d'état indique la taille du contenu.
- Désactivé : l'éditeur reste borné au canevas, comme avant.

## Propriétés → Interface → Défilement
- **Contenu — largeur / hauteur (px)** : taille minimale de la zone de contenu (`0` = automatique). Largeur utile pour `horizontal`/`both`, hauteur pour `vertical`/`both`.
- Fichier projet : `interfaces[].windowSettings.scrollContentWidth` / `scrollContentHeight`.
- Appliqué par l'aperçu, la fenêtre Application et l'application Flutter exportée (`generator.mjs`).

## Exemple
`examples/application/defilement/application-defilante.berkios.json` : menu + interfaces Vertical, Horizontal, Deux sens, avec les commandes `defiler fin | debut | droite | vers "x" | position x y`.

## Vérification
- `tsc --noEmit` et `vite build` : OK. Tests ajoutés : `studio/tests/interface-scroll-editor.test.ts`, `bridge/tests/interface-scroll-flutter.test.mjs`.
- Essai dans Chrome (Playwright) : composant glissé de y=140 à y=1920 dans une fenêtre de 600 px, contenu passé de 1524 à 2120 px, défilement automatique constaté, aucune erreur de page.
- Échecs de la suite complète du Studio : les mêmes qu'avant la modification (non liés).

## Limites
- Dart non compilé ici (`flutter analyze` à faire). Pas testé : tactile, ni le défilement en mode flex/grille.
- Le repère de centrage « canevas » centre toujours dans la fenêtre visible (premier écran).
