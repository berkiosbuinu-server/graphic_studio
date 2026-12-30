# BERKIOS GRAPHIC — ressources d’icônes embarquées

- Ajout du format de paquet `.berkios` 1.1 avec ressources de bibliothèques d’icônes encodées en Base64.
- Export limité aux bibliothèques effectivement référencées par les composants du projet.
- Le checksum SHA-256 couvre les ressources embarquées aussi bien que le projet.
- Les paquets historiques 1.0 restent compatibles.
- Ajout d’un test de régression qui valide le paquet 1.1 et détecte la modification d’un asset.
- Voir `studio/ICON_RESOURCE_BUNDLING.md` pour le contrat des générateurs de cibles et les travaux restant à effectuer.
