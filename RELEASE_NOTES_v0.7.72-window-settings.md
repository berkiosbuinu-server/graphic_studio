# BERKIOS GRAPHIC v0.7.72 — Fidélité des réglages après build

Cette version aligne la configuration des fenêtres entre le Studio et les cibles compilées. Les réglages de l'interface principale sont transmis au runtime Flutter desktop, à l'hôte Electron et à l'hôte Rust natif.

## Inclus
- Dimensions initiales provenant du canevas de l'interface principale.
- Limites minimales et maximales, redimensionnement et taille fixe.
- Position initiale, plein écran, bordures et état initial normal/maximisé/minimisé, selon les capacités de la cible.
- Configuration embarquée dans les livrables, afin que l'installateur ne perde pas les réglages.

## Vérification
- `bridge`: 68 tests passent.
- La compilation native Rust n'a pas pu être exécutée dans l'environnement de préparation, car Cargo n'y est pas installé. Le build Flutter complet doit aussi être vérifié avec le SDK Flutter de la machine de livraison.

## Limites connues
- Les réglages de fenêtre sont des propriétés de la fenêtre principale. Les modales et panneaux conservent leurs dimensions de canevas et ne deviennent pas des fenêtres natives indépendantes par cette correction.
- Android/iOS ne garantissent pas les options de taille, position ou bordure desktop. La disposition responsive continue de s'adapter à l'espace disponible.
