# BERKIOS Excel Sync — Phase 2.2

## Ajouts
- Routes `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` et `GET /auth/me`.
- JWT HS256 signé avec secret obligatoire, audience/émetteur vérifiés et expiration courte.
- Mots de passe hachés avec scrypt et sel aléatoire.
- Refresh tokens opaques stockés sous forme d'empreinte SHA-256, renouvelés par rotation et révocables.
- Création transactionnelle d'une entreprise et de son premier propriétaire à l'inscription.
- Limitation des tentatives d'inscription et de connexion.
- Journalisation des inscriptions et connexions.
- Tests unitaires de configuration, scrypt, JWT et SHA-256.

## Validation effectuée
- `node --check` sur les modules serveur et tests : réussi.
- `node --test tests/*.test.mjs` : 7 tests réussis, 0 échec.
- PostgreSQL et tests HTTP intégrés : non exécutés dans cet environnement.

## Limites restantes
- Pas encore de validation d'adresse e-mail, récupération de mot de passe ou MFA.
- Les invitations et rôles fins seront complétés en 2.3.
- Le rate limiting est en mémoire par processus ; Redis sera nécessaire pour plusieurs instances.
- Ne pas exposer le serveur publiquement avant configuration d'un secret JWT fort, HTTPS, CORS restrictif et PostgreSQL sécurisé.
