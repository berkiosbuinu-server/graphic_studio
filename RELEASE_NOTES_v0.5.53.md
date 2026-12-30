# BERKIOS GRAPHIC v0.5.53 — Rendu natif des graphiques

## Changements
- Le générateur Flutter utilise désormais un `CustomPainter` dédié pour les graphiques.
- Le type `bar` produit des barres proportionnelles, `line` une courbe avec points et `pie` un diagramme circulaire.
- Les valeurs vides ou non finies sont traitées de façon défensive ; le diagramme circulaire ignore les parts négatives.
- Mise à jour des versions visibles du Studio, du manifeste et du README généré.
- Le test de contrat vérifie explicitement la présence des trois branches de rendu.

## Validation
Les tests automatisés Node.js valident le contrat de génération et le code source Dart généré. Cela ne remplace pas `flutter analyze` ni un build natif Windows/Android ; ces deux contrôles restent à exécuter avec Flutter installé.
