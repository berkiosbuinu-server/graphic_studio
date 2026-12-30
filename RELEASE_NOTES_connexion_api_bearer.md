# Connexion aux API : Bearer token, connexion par identifiants, tous types d'API

## Ce qui change
- **Sources de données → API REST / HTTP(S)** : vraie connexion, plus seulement une configuration.
- **Protocoles** : REST/JSON, GraphQL, JSON-RPC 2.0, SOAP/XML, HTTP brut (texte, XML, formulaire).
- **Authentification** : aucune · **Bearer token** fixe · **connexion par identifiants → Bearer token** (comme l'API Medigest :
  `POST /auth/login` → `access_token`, puis `Authorization: Bearer …`) · OAuth 2.0 *client credentials* · Basic · clé d'API
  (en-tête ou paramètre) · en-tête personnalisé.
- **Connexion par identifiants** : URL, format (JSON ou formulaire), noms des champs, chemin du jeton (`a.b[0].c`), jeton de
  rafraîchissement, champs fixes. **Renouvellement automatique** : avant expiration (`expires_in` ou `exp` du JWT), puis sur
  réponse 401 (refresh_token, sinon nouvelle connexion) avec rejeu unique de la requête.
- **Gabarits** en un clic (login JSON email+mot de passe, login formulaire OAuth2, Bearer fixe, OAuth2, clé d'API, GraphQL).
- **En-têtes fixes** par source (un par ligne, sans secret).
- Boutons **Se connecter / Se déconnecter**, état « connecté · jeton valide jusqu'à … » dans la liste.
- **Action de bouton « Appeler une API REST »** : nouvelle liste « Source connectée » ; l'URL devient un chemin sur la source.
  Les anciens boutons (URL complète, sans authentification) fonctionnent comme avant.
- Les sources existantes restent valides (`auth` et `endpoint` d'avant sont repris automatiquement).

## Sécurité
- Jetons, mots de passe et clés : **mémoire seulement** (champs masqués), jamais dans le projet, le stockage local ni les exports ;
  effacés à la déconnexion et à la suppression de la source.
- Le jeton n'est envoyé **qu'à l'origine de l'URL de base** (une URL d'une autre origine est refusée).
- HTTPS obligatoire (HTTP accepté seulement sur localhost / 127.0.0.1 / ::1) ; pas d'identifiants dans l'URL ;
  en-têtes validés (CRLF, `Host`, `Cookie`… interdits) ; réponse limitée à 2 millions de caractères ; délai 15 s.
- Identifiants refusés par le serveur : effacés de la mémoire, ils sont redemandés.

## Correctif
- Les fenêtres de saisie (mot de passe, jeton, requête) s'ouvraient **derrière** la fenêtre « Sources de données » :
  elles passent au premier plan.

## Fichiers
`studio/src/model/api-connection.ts` (nouveau, module pur) · `studio/src/main.ts` · `studio/src/model/project.ts` (`apiSourceId`) ·
`studio/src/style.css` · `studio/tests/api-connection.test.ts` (19) · `studio/tests/api-connection-ui.test.ts` (5).

## Vérifications
- 24 nouveaux tests (serveur HTTP local réel : login, Bearer, refresh sur 401, expiration, OAuth2, clé d'API, Basic, GraphQL,
  JSON-RPC, SOAP, garde-fous). Suite complète : mêmes 14 échecs qu'avant (présents dans l'archive d'origine), 0 nouveau.
- Essai dans Chromium sur une API factice : gabarit → source → mauvais mot de passe → bon mot de passe → requête avec
  `Authorization: Bearer` → déconnexion ; aucun secret dans `localStorage`, aucune erreur JavaScript.

## Limites
- Navigateur / webview : le serveur doit autoriser **CORS** (en-têtes `Authorization`, `Content-Type`) pour l'origine du Studio.
- Pas encore porté : commandes BERKIOS CODE (`api-*` côté client), runtime Flutter/Dart, flux OAuth2 avec redirection
  (code d'autorisation / PKCE), WebSocket/gRPC dans l'interface des sources. Les adaptateurs du Bridge (WebSocket, SSE, OAuth)
  restent séparés.
- Corps saisis sur une seule ligne dans la fenêtre « Tester » ; les corps longs se règlent dans l'action du bouton.
- Bases SQL / PostgreSQL / NoSQL : toujours en configuration préparatoire.
