# BERKIOS v0.7.189 — Gestion d’état et réseau avancé

## Commandes ajoutées

### Gestion d’état
- `etat-observer`, `etat-notifier`, `etat-derive`, `etat-persister`
- `store-creer`, `store-dispatch`, `undo`, `redo`, `historique-annuler`

Les commandes d’état offrent un état réactif par clé, des calculs dérivés limités à des opérations autorisées, des stores avec actions `set`, `increment`, `merge` et `delete`, l’annulation/rétablissement et une persistance JSON confinée au workspace.

### Réseau et API
- HTTP : `http-post`, `http-put`, `http-delete`, `http-patch`, `http-entete`, `http-query-param`, `http-timeout`, `http-retry`, `http-backoff`
- API/protocoles : `graphql-requete`, `grpc-appeler`, `websocket-connecter`, `websocket-envoyer`, `websocket-fermer`, `sse-connecter`
- Transferts et sécurité : `upload-fichier`, `download-fichier`, `oauth-obtenir-jeton`, `oauth-rafraichir`, `webhook-recevoir`, `rate-limit-respecter`

Les requêtes HTTP utilisent les protections réseau existantes du Bridge. Les fonctions nécessitant un protocole ou service hôte (gRPC, WebSocket, SSE, reprise de transfert, OAuth et réception webhook) requièrent un `networkAdapter`; en son absence, une erreur explicite est renvoyée.

## Fichiers mis à jour
- Registre de commandes Bridge et catalogue du compilateur
- Tables d’alias générées de l’interpréteur Dart
- Tests Bridge
- `examples/gestion-etat-reseau/README.md`
- `examples/gestion-etat-reseau/etat-et-api.bk`

## Vérification
- Les tests ciblés des commandes supplémentaires passent.
- La suite Bridge compte 179 tests ; 178 passent. Un test préexistant lié à l’interpréteur Dart échoue sur la commande Studio `naviguer-vers`, qui n’est pas liée à cette livraison.
