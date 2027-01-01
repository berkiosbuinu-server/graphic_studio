# Gestion d’état & réseau avancé

Exemples de commandes BERKIOS. Les commandes d’état sont en mémoire pendant la session du Bridge, sauf `etat-persister` qui écrit dans `.berkios-state.json` du workspace.

## État observable et store

```berkios
etat-notifier("compteur", 1)
etat-observer("compteur")
etat-derive("total", "somme", ["compteur", "bonus"])
store-creer("panier", {"quantite": 0})
store-dispatch("panier", {"type":"increment", "key":"quantite", "amount":1})
undo()
redo()
etat-persister("compteur", "sauver")
```

`etat-derive` accepte `somme`, `concatener`, `et`, `ou`, `egal`. `store-dispatch` accepte `set`, `increment`, `merge`, `delete`.

## Requêtes HTTP

```berkios
http-entete("authorization", "Bearer <jeton>")
http-timeout(8000)
http-query-param("https://api.example.test/items", "page", "2")
reseau-http-get("https://api.example.test/items")
http-post("https://api.example.test/items", "{\"nom\":\"Exemple\"}")
http-patch("https://api.example.test/items/1", "{\"nom\":\"Modifié\"}")
http-delete("https://api.example.test/items/1")
http-backoff(3, 250, 10000)
rate-limit-respecter("api-items", 60, 60000)
```

Les requêtes réseau appliquent les protections SSRF du Bridge. Ne placez pas de jetons secrets en clair dans des exemples ou dans le code partagé.

## Réseau avancé intégré au Bridge

```berkios
http-retry("GET", "https://api.example.test/health", {"retries": 3, "backoffMs": 250})
download-fichier("https://example.test/archive.bin", "downloads/archive.bin", {"chunkSize": 262144})
upload-fichier("https://api.example.test/upload", "exports/report.bin", {"method": "POST"})
```

`http-retry` prend en charge GET, POST, PUT, PATCH, DELETE et HEAD avec un nombre de tentatives borné. `download-fichier` demande des segments HTTP Range et conserve le fichier `.part` si une reprise est nécessaire. `upload-fichier` envoie un fichier du workspace (10 Mio maximum) en POST ou PUT. Le serveur doit accepter les méthodes et, pour une reprise, les requêtes Range.

## Adaptateurs fournis par l’hôte

`webhook-recevoir`, `webhook-lire` et `webhook-fermer` disposent d’un récepteur HTTP natif local à file bornée. `grpc-appeler` utilise un client gRPC optionnel et des fichiers `.proto` confinés au workspace. Les flux gRPC, ainsi que les intégrations spécialisées, peuvent toujours être délégués à un `networkAdapter` fourni par l’application hôte.
