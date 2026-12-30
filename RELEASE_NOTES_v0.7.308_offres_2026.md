# BERKIOS GRAPHIC 2026 — v0.7.308

## Harmonisation des offres annuelles

- Free : gratuit, 50 composants, création d’applications autonomes et CLI ; aucun build mobile ou Web.
- Starter : 25 USD/an, 150 composants, build mobile, applications autonomes et CLI.
- Pro : 48 USD/an, composants illimités, tous les builds, CLI, mode Excel et création de sites Web.
- Premium : 89 USD/an, toutes les capacités Pro ; co-working annoncé comme fonctionnalité à venir (non activée).
- Suppression de la présentation promotionnelle et des anciens prix mensuels.
- Ajout du plan Starter au catalogue de comptes, licences et paiements.
- Version de Studio et backend : 0.7.308 ; identité commerciale : BERKIOS GRAPHIC 2026.

## Note de déploiement

Le backend migre les contraintes SQLite des tables subscriptions, licenses et cash_payments sans supprimer les données existantes. Les anciennes souscriptions sont conservées telles quelles ; les nouveaux codes payants sont émis pour 12 mois par défaut.
