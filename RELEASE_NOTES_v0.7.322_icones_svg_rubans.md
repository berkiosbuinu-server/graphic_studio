# v0.7.322 — Icônes SVG dans tous les rubans

- Nouveau module `studio/src/ribbon-icons.ts` : 118 icônes SVG (trait 24×24, `currentColor`) → suivent les thèmes clair/sombre,
  le survol et l'état actif.
- Onglets Accueil, Insertion, Disposition, Sources de données, Déploiements, Code, Design, Affichage, Aide :
  chaque bouton a maintenant sa propre icône (81 boutons fixes + composants de base + composants Dessin).
  Avant, seule une trentaine de glyphes avait un équivalent SVG ; les autres affichaient un « + » générique ou un emoji.
- Verrouiller / Déverrouiller : l'icône change (cadenas fermé / ouvert) en SVG.
- `installRibbonSvgIcons()` ignore désormais les boutons qui ont déjà une icône dédiée.
- CSS : icônes 24 px sur les grands boutons, 16 px sur les petits boutons de composants.

Fichiers : studio/src/main.ts, studio/src/ribbon-icons.ts (nouveau), studio/src/ribbon-compact.css
