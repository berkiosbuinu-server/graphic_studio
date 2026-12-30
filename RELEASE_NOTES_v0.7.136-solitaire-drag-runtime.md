# BERKIOS GRAPHIC v0.7.136 — interactions natives du Solitaire

## Objectif

Faire progresser le Solitaire en véritable projet BERKIOS : le jeu reste défini dans `examples/solitaire.berkios.json`, utilise `gamecanvas` et les commandes MyGame exécutées par le runtime BERKIOS embarqué dans les applications générées.

## Changements

- Le canevas natif Flutter généré transmet les taps au script BERKIOS via `onTapUp`.
- Les gestes de glissement sont détectés par `onPanStart`, `onPanUpdate` et `onPanEnd`.
- Un glissement significatif est traduit en sélection à la source puis activation de la destination dans le moteur BERKIOS; les règles et l'état du jeu restent dans le runtime, et non dans le widget Flutter.
- Les coordonnées sont converties de la taille visible du composant vers les dimensions de conception du canevas.
- Ajout d'un test de contrat garantissant que le projet Solitaire est un projet BERKIOS `gamecanvas`, sans dépendance à une URL HTML, et que l'application Flutter générée embarque les commandes natives.

## Vérifications effectuées

Commande exécutée dans `bridge/` :

```sh
node --experimental-strip-types --test tests/game-canvas.test.mjs
```

Résultat du test ciblé : 4 tests réussis, 0 échec.

Suite Bridge complète exécutée ensuite : 132 tests réussis, 0 échec.

## Limites restantes

- Le test vérifie les contrats de génération et la structure, pas une partie jouée à la main sur un appareil.
- La compilation réelle Windows/Android doit être exécutée sur une machine équipée des SDK requis.
- Le runtime emploie une interaction par sélection-source puis destination pour garantir le même traitement des règles; l'animation visuelle continue du glissement et le retour visuel du paquet sous le pointeur ne sont pas encore implémentés.
