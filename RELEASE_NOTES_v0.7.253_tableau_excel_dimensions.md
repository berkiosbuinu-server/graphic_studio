# BERKIOS GRAPHIC v0.7.253 — Dimensions du tableau Excel

## Ajouts
- Redimensionnement des colonnes par glisser-déposer de la bordure droite de l'en-tête dans l'aperçu.
- Double-clic sur la poignée d'une colonne pour ajuster sa largeur au contenu (échantillon des 200 premières lignes).
- Largeurs personnalisées enregistrées dans `tableColumnWidths` et conservées par la normalisation du projet.
- Réglage de la hauteur des lignes (`tableRowHeight`) et de l'en-tête (`tableHeaderHeight`).
- Option « Figer l'en-tête » (`tableStickyHeader`) pour le défilement vertical.
- Dimensions appliquées uniquement au mode Tableau Excel afin de ne pas modifier les tableaux standards.

## Limites connues
- Les poignées de redimensionnement sont disponibles dans l'aperçu Studio. Vérifier séparément le rendu Flutter avant de considérer les dimensions comme portables vers toutes les cibles.
- L'ajustement automatique est une estimation basée sur la longueur du texte, pas sur la mesure exacte des polices.
- La sélection de lignes/colonnes entières et le redimensionnement des lignes à la souris restent à réaliser.
- Dépendances non installées dans cet environnement : compilation TypeScript complète non exécutée.
