# BERKIOS Excel Sync Server — Phase 2.2

Serveur autonome de synchronisation multi-utilisateur et multi-entreprise. Cette livraison active l'authentification et les premières protections d'accès. Les routes classeurs, versions et Push/Pull restent à développer.

## Prérequis
- Node.js 22.18 ou supérieur
- Docker Desktop ou PostgreSQL 16+

## Installation locale (PowerShell)
```powershell
cd client-serveur/excel-sync-server
Copy-Item .env.example .env
# Générer un secret fort et le placer dans JWT_SECRET du fichier .env :
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
docker compose up -d postgres
npm install
npm run migrate
npm test
npm run dev
```

Ne jamais utiliser le secret d'exemple en production. Configurez `JWT_SECRET` avec au moins 32 caractères aléatoires, `DB_SSL=true` si PostgreSQL distant le permet, `CORS_ORIGINS` avec les seules origines nécessaires et `HOST=127.0.0.1` derrière un reverse proxy TLS. `TRUST_PROXY=true` uniquement si le serveur est réellement derrière un proxy de confiance.

## Routes d'authentification
Base : `/api/v1/excel-sync/auth`

| Méthode | Route | Description |
|---|---|---|
| POST | `/register` | Crée un compte et son entreprise propriétaire |
| POST | `/login` | Authentifie un utilisateur et ouvre une session |
| POST | `/refresh` | Renouvelle les deux jetons (rotation du refresh token) |
| POST | `/logout` | Révoque le refresh token fourni |
| GET | `/me` | Profil et entreprises accessibles (Bearer JWT) |

### Inscription
```json
{
  "email": "admin@exemple.com",
  "password": "UnePhraseDePasseTresSolide!2026",
  "displayName": "Administrateur",
  "companyName": "Entreprise Exemple",
  "deviceLabel": "PC bureau"
}
```
Le mot de passe doit comporter au moins 12 caractères. La réponse inclut `accessToken`, `refreshToken`, `expiresIn`, `sessionId`, l'utilisateur et l'entreprise nouvellement créée. Le premier utilisateur reçoit le rôle `owner`.

### Connexion
```json
{ "email": "admin@exemple.com", "password": "UnePhraseDePasseTresSolide!2026", "deviceLabel": "PC bureau" }
```

### Profil
```powershell
$headers = @{ Authorization = "Bearer $accessToken" }
Invoke-RestMethod -Headers $headers http://127.0.0.1:9200/api/v1/excel-sync/auth/me
```

### Renouvellement et déconnexion
`POST /refresh` reçoit `{ "refreshToken": "..." }`. Chaque renouvellement remplace le refresh token précédent. `POST /logout` reçoit le refresh token courant et révoque la session. Les refresh tokens ne sont stockés qu'en empreinte SHA-256 en base.

## Sécurité incluse
- JWT HS256 avec vérification de signature, issuer, audience et expiration.
- Jeton d'accès court (15 minutes par défaut).
- Refresh tokens aléatoires, stockés hachés, rotatifs et révocables.
- Mots de passe hachés avec scrypt (sel aléatoire, paramètres explicites).
- Limitation des tentatives login (10 / 15 min) et inscription (5 / heure) par IP.
- Requêtes SQL paramétrées, réponses d'erreur sans détails internes.
- Vérification de l'état du compte sur les routes protégées.
- Journalisation de l'inscription et de la connexion.

Les limites de débit intégrées sont locales au processus : en déploiement multi-instance, il faudra les déplacer vers Redis. Prévoir HTTPS obligatoire, sauvegardes PostgreSQL, rotation du secret JWT et surveillance des journaux en production. La validation d'adresse e-mail, la récupération de mot de passe, MFA et invitations sont hors périmètre 2.2.

## Tests
`npm test` exécute les tests de configuration, de hachage de mot de passe et de signature JWT sans exiger PostgreSQL. Les tests d'intégration HTTP et base seront ajoutés dans le pipeline de validation serveur.
