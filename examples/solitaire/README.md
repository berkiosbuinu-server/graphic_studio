# Solitaire Klondike — application BERKIOS

Le jeu exécutable est défini par `../solitaire.berkios.json` et le code BERKIOS CODE de son composant `plateau`. Le moteur commun `bridge/runtime/berkios_script.dart` contient les règles et le rendu natif MyGame. Il ne dépend pas d’une page HTML.

Le dossier `assets/` conserve les SVG de cartes provenant du projet de référence Python/Flet pour une éventuelle intégration comme sprites. Ils ne sont pas nécessaires au rendu natif actuel, qui dessine les cartes avec les primitives canevas BERKIOS.

Pour compiler l’application, ouvrir le projet dans BERKIOS GRAPHIC, puis utiliser l’onglet Déploiements et sélectionner la plateforme voulue. La compilation native doit être vérifiée avec le SDK Flutter installé.
