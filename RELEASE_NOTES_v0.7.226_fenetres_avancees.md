# BERKIOS GRAPHIC v0.7.226 — Fenêtres natives avancées

## Nouveautés

- Le bloc `application > fenêtre` accepte désormais les propriétés `largeur minimale`, `hauteur minimale`, `largeur maximale`, `hauteur maximale`, `sans bordure`, `plein écran`, `position x`, `position y` et `taille fixe`.
- Le compilateur transmet ces options à l'hôte Rust pour la cible desktop.
- Les fenêtres secondaires créées par `window.berkiosNative.createWindow({...})` acceptent maintenant `resizable`, `frameless`, `maximized`, `fullscreen`, `x`, `y`, `minWidth`, `minHeight`, `maxWidth` et `maxHeight` en plus du titre, de l'URL et des dimensions.
- Les mots-clés sont définis dans les lexiques français, anglais, espagnol et swahili.
- L'exemple `compiler/examples/fenetres-natives.fr.bk` montre les options avancées.

## Exemple BERKIOS

```text
application "Mon application"
  fenêtre
    titre "Mon application v1.0.0"
    largeur 1200
    hauteur 800
    largeur minimale 600
    hauteur minimale 400
    largeur maximale 1600
    hauteur maximale 1200
    redimensionnable oui
    maximisée non
    sans bordure non
    plein écran non
    position x 100
    position y 80
    taille fixe non
```

## Validation

- Tests JavaScript : 158 réussis, 0 échec.
- La compilation Rust et l'ouverture graphique doivent être vérifiées sous Windows avec `build-host.bat`, car Cargo n'est pas disponible dans l'environnement de génération.
