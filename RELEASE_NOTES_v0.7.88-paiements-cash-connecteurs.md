# BERKIOS GRAPHIC v0.7.88 — Registre des paiements cash et connecteurs préparatoires

## Ajouts
- Registre SQLite des encaissements cash avec compte, montant, devise USD/CDF, offre, durée, référence, note, statut et date.
- `POST /api/admin/payments/cash-record` : enregistre un encaissement confirmé et crée son code de licence dans une transaction SQLite atomique. Le code n'est retourné qu'une seule fois.
- `GET /api/admin/payments` : derniers encaissements et totaux séparés par devise.
- `GET /api/payments/providers` : expose explicitement l'état désactivé des connecteurs Orange Money, M-Pesa, Airtel Money, Flutterwave et Stripe.
- Tableau `/admin` mis à jour pour encaisser, consulter le registre et afficher les connecteurs.

## Important
- Les paiements en ligne ne sont pas actifs. Aucune API fournisseur ni webhook signé n'est simulé.
- Les montants sont enregistrés tels que saisis; la conversion USD/CDF n'est pas calculée automatiquement.
- Le code de licence est associé à un paiement enregistré; son texte en clair n'est pas stocké.
- Accès super_admin toujours protégé par `X-Berkios-Admin-Token`; utiliser HTTPS en production.
