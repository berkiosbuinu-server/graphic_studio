# BERKIOS GRAPHIC v0.7.39 — correctif onglets bloqués

## Correction
- Au premier lancement (aucune langue enregistrée), `studioLanguage` valait `null` : `localStorage.getItem()` renvoyait `null` alors que seule la validation utilisait le repli `"fr"`.
- `studioText()` levait alors une exception à chaque appel, ce qui interrompait le démarrage avant le branchement des gestionnaires : onglets du ruban (Accueil, Insertion…) et onglets du panneau Propriétés (Composant, Interface, Projet) restaient inertes.
- La langue est désormais lue par `readStoredStudioLanguage()` (repli sûr sur `fr`, `localStorage` protégé par try/catch) et `studioText()` ne peut plus lever d'exception.

## Vérification
- Test navigateur (Chromium) : 6 onglets du ruban + 3 onglets Propriétés cliquables, aussi après changement de langue, aucune erreur JS.
