# BERKIOS GRAPHIC v0.7.89 — Facturation, reçus imprimables et rapports mensuels

## Nouveautés

- Numéro de facture/reçu unique `BK-AAAA-NNNNNN` créé à l'enregistrement du paiement cash.
- Migration SQLite non destructive pour les bases existantes : numéros ajoutés aux encaissements antérieurs, champs de remboursement ajoutés.
- Endpoint `GET /api/admin/payments/:id/invoice` protégé par `X-Berkios-Admin-Token` pour consulter les données du reçu.
- Tableau d'administration avec reçu imprimable et option du navigateur « Enregistrer au format PDF ».
- Endpoint `GET /api/admin/reports/monthly?month=AAAA-MM` donnant les totaux encaissés et remboursés séparément par devise.
- Endpoint `POST /api/admin/payments/:id/refund` avec motif obligatoire, contrôle des doublons et journal d'audit.
- Les remboursements sont exclus des totaux d'encaissement courant.

## Limites explicites

- Le reçu PDF est créé via la fonction d'impression du navigateur; le serveur ne génère pas directement un fichier PDF signé.
- Le remboursement met à jour le registre financier, mais ne révoque pas automatiquement la licence ou l'abonnement. L'administrateur doit examiner et effectuer cette action séparément si nécessaire.
- Les rapports mensuels utilisent le mois UTC de la date d'encaissement. La fiscalité, les taxes et les coordonnées légales de l'entreprise doivent être configurées selon le pays d'exploitation.
- Aucun fournisseur Mobile Money ou carte bancaire n'est activé dans cette version.

## Validation

- Tests backend : signature de licence et cycle d'abonnement/paiement réussis.
- Vérification syntaxique du serveur Node.js et du JavaScript du tableau réussie.
