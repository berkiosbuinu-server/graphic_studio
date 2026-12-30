# BERKIOS GRAPHIC v0.7.191 — panneau de thème de l’application

## Ajouts
- Ajout d’un bouton « Design app » et d’un panneau de configuration du thème du projet.
- Ajout de préréglages Océan, Forêt, Sunset, Neutre et Sombre OLED.
- Ajout du mode d’affichage clair, sombre ou automatique.
- Ajout de réglages de couleurs pour les palettes claire et sombre et d’un aperçu de ces couleurs.
- Enregistrement du thème dans `BerkiosProject.designTheme` avec sauvegarde automatique du projet.
- Conservation de la compatibilité des projets historiques qui ne contiennent pas de thème.
- Ajout de styles adaptatifs pour le panneau et d’un anneau de focus visible.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 902 tests réussis.
- Le build Vite n’a pas pu être exécuté dans cet environnement, car les dépendances locales (`vite`) ne sont pas installées.

## Limites connues
Cette étape met en place le panneau de configuration et persiste les jetons dans le projet. L’application systématique de tous les jetons dans le runtime Web et le générateur Flutter reste à intégrer dans les étapes suivantes de la phase A.
