# v0.7.315 — Onglet Disposition

- Les boutons Aligner / Répartir / Dimensions identiques sont désactivés tant que la sélection est insuffisante
  (2 composants minimum, 3 pour Répartir) ou verrouillée, avec l'explication dans l'infobulle.
- Tous les boutons sont désactivés hors mode Création.
- Ordre d'empilement : Premier plan, Avancer, Reculer, Arrière-plan agissent sur toute la multi-sélection
  en conservant l'ordre relatif des composants choisis (avant : un seul composant).
- Nouveaux boutons Avancer / Reculer (un niveau à la fois), disposition en 2 × 2.

Fichiers : studio/src/main.ts, studio/src/style.css, studio/src/ribbon-compact.css
