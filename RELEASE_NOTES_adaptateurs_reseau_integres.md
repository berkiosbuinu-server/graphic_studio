# BERKIOS — adaptateurs réseau intégrés

## Ajouts
- `http-retry` prend en charge les méthodes HTTP courantes avec un nombre de tentatives et un backoff exponentiel bornés.
- `download-fichier` prend en charge les segments HTTP Range, conserve un fichier `.part` en cas d'interruption et vérifie les tailles annoncées.
- `upload-fichier` envoie un fichier du workspace via POST ou PUT, avec limite de taille et confinement du chemin.
- Les adaptateurs personnalisés fournis par `options.networkAdapter` restent prioritaires sur les implémentations intégrées.

## Sécurité et limites
- Les protections HTTP du Bridge (HTTP/HTTPS uniquement, blocage des adresses privées par défaut, timeout et tailles limitées) sont conservées.
- Le téléchargement reprend uniquement si le serveur prend en charge les requêtes Range correctement.
- gRPC, WebSocket, SSE, OAuth et la réception webhook restent dépendants d'un adaptateur de l'application hôte.
- Les tests couvrent retry, téléchargement segmenté et upload local; ils ne valident pas l'interopérabilité avec chaque serveur externe.
