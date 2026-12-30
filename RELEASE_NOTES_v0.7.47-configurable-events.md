# BERKIOS GRAPHIC v0.7.47 — Événements configurables

## Ajouts
- Inspecteur « Événements configurables » avec édition JSON des événements par composant.
- Exécution des actions au clic, changement, focus, perte de focus et chargement de l’interface.
- Validation des structures JSON, avec limites sur le nombre d’événements et d’actions.
- Actions prises en charge : message, lien externe, navigation, visibilité d’un composant, réinitialisation, actualisation, impression et fermeture/retour.
- Les actions d’événement n’écrasent pas les actions natives spécifiques du composant.

## Vérifications
Depuis le dossier `studio` : `npm test`, `npm run typecheck`, puis `npm run build`.
