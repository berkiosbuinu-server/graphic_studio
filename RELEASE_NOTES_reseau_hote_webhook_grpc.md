# Réseau hôte : webhook natif et client gRPC unary

## Ajouts
- `webhook-recevoir(name, options?)` démarre un endpoint HTTP POST natif. Par défaut, il écoute sur `127.0.0.1` et choisit un port libre si `port: 0`.
- `webhook-lire(name, limit?)` récupère les événements en file; la file est bornée à 100 événements et les corps à 256 Kio.
- `webhook-fermer(name)` arrête le récepteur.
- `grpc-appeler(options, method, payload?)` effectue un appel unary avec un `.proto` situé dans le workspace, via les dépendances optionnelles `@grpc/grpc-js` et `@grpc/proto-loader`.
- Le catalogue du Bridge et celui du compilateur ont été synchronisés; deux commandes webhook sont ajoutées.

## Sécurité / limites
- Pour les webhooks exposés sur toutes les interfaces (`0.0.0.0` ou `::`), un secret d'au moins 24 caractères est obligatoire dans `options.secret`; les clients doivent le fournir dans `X-Berkios-Webhook-Token`. Comme le listener intégré utilise HTTP, exposer le port directement sur Internet n'est pas recommandé : placer un reverse proxy HTTPS devant.
- Le récepteur ne vérifie pas les signatures spécifiques à un fournisseur ni les nonces anti-rejeu; ajouter ces contrôles avant de traiter des événements sensibles.
- Les appels gRPC hors boucle locale exigent `options.tls: true`. Seuls les appels unary sont intégrés; le streaming nécessite un adaptateur hôte.
- Installation gRPC facultative depuis `bridge/` : `npm install @grpc/grpc-js @grpc/proto-loader`.

## Vérifications
- Tests ciblés Bridge : 35 réussis.
- Tests complets Bridge : 186 réussis; un test préexistant lié à la commande Studio `naviguer-vers` échoue indépendamment de ces changements.
