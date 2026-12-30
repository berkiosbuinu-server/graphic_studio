# BERKIOS GRAPHIC v0.7.90 — Historique client, échéances et export comptable

## Ajouts
- Historique super_admin d'un compte : abonnements successifs, dates de début/expiration, source, fournisseur, paiements, numéros de reçus et remboursements.
- Alertes d'expiration consultables pour les abonnements Pro/Premium dans 1 à 90 jours, avec filtre par horizon et jours restants.
- Export CSV comptable mensuel protégé par le jeton super_admin, comprenant reçus, paiements et remboursements.
- Protection des cellules CSV contre l'injection de formules dans les tableurs.
- Tests backend ajoutés pour l'historique, les échéances, l'export CSV et les refus d'accès sans jeton.

## Limites explicites
- Les alertes sont visibles dans le tableau de bord. Aucun e-mail/SMS automatique n'est envoyé : aucun fournisseur de notification n'est configuré dans cette version.
- L'export CSV est disponible ; il ne remplace pas une intégration comptable certifiée ou un logiciel fiscal local.
- Les connecteurs de paiement en ligne restent désactivés jusqu'à configuration et validation des fournisseurs.
- Le reçu imprimable continue d'utiliser la fonction d'impression du navigateur (enregistrement PDF possible depuis celui-ci).
