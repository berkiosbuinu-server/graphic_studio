# Adaptateurs WebSocket, SSE et OAuth

- Implémentation native WebSocket avec identifiants de connexion, envoi borné et fermeture explicite.
- Ajout du parsing SSE borné et validation de `Content-Type`.
- Ajout des flux OAuth 2.0 client credentials et refresh token via endpoint configuré.
- gRPC et réception de webhooks restent des extensions host-adapter explicites.
- Tests locaux ajoutés pour SSE et OAuth; les tests utilisent un serveur local de test.
