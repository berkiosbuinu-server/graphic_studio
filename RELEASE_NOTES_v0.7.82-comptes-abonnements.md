# v0.7.82 — Comptes, licences et abonnements BERKIOS

- Inscription par e-mail, téléphone et mot de passe; connexion par e-mail ou téléphone.
- Suppression du changement de plan de démonstration côté utilisateur.
- Profil avec résumé d'offre, prix, code de licence mensuel et liaison de licence à une machine.
- Backend: abonnements persistants, fenêtre de grâce de 48 h puis retour Free, routes super_admin pour activer une offre ou émettre un code après paiement cash.
- Point d'extension de paiement en ligne préparé sans prétendre qu'un paiement est actif.
- Session locale mise en cache pour permettre la reprise hors ligne après une première connexion; l'état doit être synchronisé au retour d'Internet.

## À compléter avant déploiement VPS

- Ajouter un vérificateur de licence hors ligne signé et des tests anti-manipulation d'horloge.
- Appliquer les limites de composants/build dans le Bridge et tous les runtimes, pas seulement dans l'interface.
- Mettre HTTPS, secrets de production, rate limiting, récupération de compte, vérification d'identité et sauvegardes.
- Intégrer les webhooks signés des fournisseurs de paiement.
