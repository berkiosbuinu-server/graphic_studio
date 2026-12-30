# Phase A — fondations du système de design

Cette première tranche ajoute :
- `design-tokens.json` comme référence lisible des jetons Océan (palette claire/sombre, espacements, rayons, élévation, typographie et mouvement) ;
- `studio/src/model/design-tokens.ts` avec types, valeurs par défaut, normalisation défensive et export des variables CSS ;
- `designTheme` facultatif au modèle projet, initialisé pour les nouveaux projets. Son caractère facultatif conserve la compatibilité des projets antérieurs ;
- des tests unitaires pour la normalisation et les variables CSS.

## État / limite de cette tranche
C'est la fondation de P0, pas encore l'intégration complète du sélecteur de thème. La prochaine étape est de brancher les contrôles Studio, l'aperçu Web et `bridge/generator.mjs` sur `designTheme`, puis d'ajouter les tests visuels avant de migrer les couleurs historiques. Les anciens hex littéraux restent intentionnellement inchangés à ce stade.
