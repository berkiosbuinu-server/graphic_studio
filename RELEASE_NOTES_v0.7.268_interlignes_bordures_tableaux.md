# BERKIOS GRAPHIC v0.7.268 — Interlignes et bordures de tableaux

## Studio
- Réglage de l'interligne du texte des cellules, séparé de la hauteur globale des lignes.
- Gestion des bordures inspirée de Microsoft Word : aucune, continue, tirets, pointillés ou double ; couleur et épaisseur réglables.
- Activation indépendante de la bordure extérieure, des séparations horizontales et des séparations verticales.
- Les réglages sont enregistrés dans les propriétés du composant et conservés dans les projets existants.

## Applications Flutter générées
- L'interligne configuré est appliqué au texte des cellules et en-têtes.
- Les bordures extérieure, horizontales et verticales suivent les options du composant.
- Les tableaux sans configuration explicite conservent un quadrillage sobre par défaut.

## Compatibilité
- Les propriétés existantes de hauteur, largeur, édition, sélection et pagination restent inchangées.
- Les projets existants n'ont pas besoin d'être convertis.
- Le style double est représenté par un trait continu dans le rendu Flutter Material lorsque le moteur ne permet pas un double trait natif.

## Validation
- Vérifier le typecheck et le build Studio.
- Vérifier `node --check bridge/generator.mjs` et les tests du générateur.
- Exécuter `flutter analyze` puis compiler les cibles sur une machine équipée de Flutter.
