# BERKIOS GRAPHIC v0.7.282 — Excel Sync Server, Phase 2.1

## Ajouts
- Création du service indépendant `client-serveur/excel-sync-server`, distinct du serveur d'hébergement des applications et du moteur Excel Cloud.
- Initialisation Node.js/Express 5 et pool PostgreSQL avec configuration contrôlée.
- Endpoints de santé `/health/live`, `/health/ready` et état `/api/v1/excel-sync/server/status`.
- Migration PostgreSQL fondatrice : entreprises, utilisateurs, membres, invitations, classeurs, permissions, versions, opérations de synchronisation, curseurs, conflits, sessions, présence et journal d'audit.
- Exécuteur de migrations transactionnel, verrouillé par advisory lock et protégé par empreinte SHA-256.
- Compose local PostgreSQL 16, `.env.example`, documentation Windows/PowerShell et tests de configuration.

## Limites
- Authentification JWT, rôles appliqués par middleware et invitations fonctionnelles : phase 2.2/2.3.
- Routes de gestion des classeurs, stockage binaire et Push/Pull : phases suivantes.
- WebSocket et Redis : phase 2.8.

## Vérifications prévues sur Windows
```powershell
cd client-serveur/excel-sync-server
Copy-Item .env.example .env
docker compose up -d postgres
npm install
npm run migrate
npm test
npm run dev
```
