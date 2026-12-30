# Adaptateurs réseau avancés

## WebSocket
- `websocket-connecter(url, options?)` renvoie `connectionId`. Node.js doit fournir l'API WebSocket globale. `wss://` est recommandé; `ws://` est refusé hors boucle locale sauf configuration explicite du Bridge.
- `websocket-envoyer(connectionId, message)` envoie une chaîne ou un objet JSON (256 Kio maximum).
- `websocket-fermer(connectionId)` ferme la connexion. Les connexions sont conservées uniquement dans le processus Bridge et perdues à son redémarrage.

## SSE
`sse-connecter(url, options?)` vérifie le type `text/event-stream` et parse les événements reçus dans une réponse limitée. Cette implémentation bornée n'est pas un abonnement permanent; pour un flux de longue durée, injectez un `networkAdapter` dans l'hôte.

## OAuth 2.0
`oauth-obtenir-jeton(provider, options)` attend `tokenUrl`, `clientId`, `clientSecret`, et facultativement `scope` ou `audience`; il utilise `client_credentials` par défaut. `oauth-rafraichir(provider, options)` peut recevoir `refreshToken` dans les options, avec les mêmes champs d'endpoint/client. Le résultat renvoie le jeton au programme appelant : ne l'écrivez jamais dans les logs ou dans des fichiers publics. Utilisez HTTPS et un gestionnaire de secrets de l'application. Les identifiants client ne doivent pas être embarqués dans du code client distribué.

## gRPC et Webhooks
`webhook-recevoir`, `webhook-lire` et `webhook-fermer` disposent maintenant d’un récepteur HTTP natif avec file bornée (100 événements, corps de 256 Kio). Par défaut, le récepteur écoute uniquement sur localhost. Pour écouter sur toutes les interfaces, un secret d’au moins 24 caractères est obligatoire et doit être envoyé dans `X-Berkios-Webhook-Token`. Pour les intégrations Internet, ajoutez aussi une validation de signature du fournisseur et une protection anti-rejeu au niveau de l’application.

`grpc-appeler` prend en charge les appels unary avec un fichier `.proto` situé dans le workspace. Il nécessite les dépendances optionnelles `@grpc/grpc-js` et `@grpc/proto-loader` (`npm install @grpc/grpc-js @grpc/proto-loader` depuis `bridge/`). Les appels gRPC en streaming ne sont pas pris en charge par le client intégré; ils nécessitent un adaptateur hôte.

## Sécurité
Les URL sont soumises aux contrôles réseau du Bridge; l'accès aux adresses privées dépend de `allowPrivateNetwork`. N'activez cette option que dans un environnement contrôlé. Les jetons sont des secrets. Configurez les permissions, la rotation et la durée de vie côté fournisseur.
