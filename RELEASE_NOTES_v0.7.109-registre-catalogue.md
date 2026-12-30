# BERKIOS GRAPHIC v0.7.109 — Catalogue connecté au registre commun

## Changements

- Ajout d’une action explicite « Charger extensions » dans la bibliothèque du Studio.
- Le Studio appelle le Bridge `POST /api/packages/registry` en conservant le mécanisme de session et de jeton existant.
- La réponse est validée avec le contrat `berkios-package-registry/1` avant son affichage.
- Les composants déclaratifs externes sont ajoutés à une catégorie distincte « Extensions externes » avec leur paquet, version et plateformes cibles.
- Les métadonnées du registre sont affichées comme données ; aucun code provenant du manifeste n’est exécuté.
- Les composants externes restent désactivés tant qu’un adaptateur de rendu compatible n’est pas déclaré et pris en charge par le générateur. Cette limite est volontaire : elle évite d’insérer silencieusement un composant générique qui ne serait pas réellement rendu à la compilation.
- Ajout de tests de contrat pour l’action de chargement, la validation et l’état non ajoutable des extensions sans adaptateur.

## Vérifications

- Studio : 530 tests réussis.
- Bridge : 100 tests réussis.
- TypeScript : `tsc --noEmit` réussi.
- `npm run build` non terminé dans cet environnement, car la dépendance locale `vite` n’est pas installée (`vite: not found`).
- Aucun déploiement sur `dev.berkios.online` n’a été effectué.

## Étape suivante

Relier la sélection d’une extension à son adaptateur vérifié et à la résolution de dépendances pendant la génération. Les extensions sans adaptateur doivent rester indisponibles dans le canevas.
