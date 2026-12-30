# BERKIOS GRAPHIC v0.7.87 — Tableau d’administration des abonnements

## Nouveautés
- Tableau d’administration disponible sur `/admin` sur le backend.
- Recherche des comptes par e-mail ou téléphone (100 résultats maximum).
- Activation/renouvellement d’une offre Free, Pro ou Premium.
- Émission de codes de licence Pro/Premium après paiement cash, affichés une seule fois.
- Transfert autorisé de machine et révocation avec motif.
- Consultation des 100 événements d’audit les plus récents.
- Routes d’administration protégées par `X-Berkios-Admin-Token` et `BERKIOS_SUPER_ADMIN_TOKEN`.
- Jeton administrateur gardé uniquement en mémoire dans la page; aucune persistance locale.
- En-têtes de sécurité et politique CSP pour la page `/admin`.

## Routes ajoutées
- `GET /admin`
- `GET /api/admin/users?q=...`
- `GET /api/admin/audit`

## Déploiement
- Configurer `BERKIOS_SUPER_ADMIN_TOKEN` sur le serveur VPS avec un secret long et aléatoire.
- Publier le backend uniquement derrière HTTPS; ne jamais intégrer le jeton dans le Studio, le Bridge, le dépôt Git ou le navigateur.
- Limiter l’accès à `/admin` par VPN ou contrôle d’accès réseau si possible.
- La page permet les opérations administratives, mais elle ne remplace pas une politique de sauvegarde SQLite, de rotation de secret ou de supervision.

## Limites
- Le tableau montre jusqu’à 100 comptes et 100 événements récents, sans pagination.
- Les paiements en ligne et Mobile Money ne sont pas activés par cette version.
- Les baux hors ligne déjà signés peuvent rester valides jusqu’à leur expiration maximale de 24 heures.
