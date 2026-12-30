# BERKIOS GRAPHIC v0.7.139 — 50 commandes système supplémentaires

Le catalogue des commandes système du Bridge passe de **35 à 85 commandes actives**. Toutes sont décrites dans le registre en quatre langues (FR/EN/ES/SW), soumises à une permission explicite et testées. Aucune n'exécute de shell ni de processus.

## Ce qui est ajouté (50)
| Domaine | Nb | Commandes |
|---|---|---|
| Réseau | 14 | `reseau-connecte` `reseau-url-accessible` `reseau-latence` `reseau-ip-locale` `reseau-nom-hote` `reseau-dns-resoudre` `reseau-http-get` `reseau-http-post` `reseau-telecharger` `reseau-entetes` `reseau-port-verifier` `reseau-interface-lister` `reseau-proxy-lire` `reseau-statut` |
| Système | 8 | `systeme-demarrage` `systeme-plateforme` `systeme-modele-processeur` `systeme-charge` `systeme-memoire-utilisee` `systeme-pid` `systeme-version-runtime` `systeme-separateur-chemin` |
| Sécurité et session | 7 | `permission-verifier` `secret-masquer` `chaine-hachage` `chaine-hmac` `uuid-generer` `session-id` `nombre-aleatoire-securise` |
| Données | 4 | `chaine-encoder-hex` `chaine-decoder-hex` `chaine-encoder-url` `chaine-decoder-url` |
| Terminal | 1 | `terminal-valider-commande` (valide la syntaxe d'une ligne et une liste blanche de programmes, **sans l'exécuter**) |
| Fichiers du workspace | 16 | `disque-lire-texte` `disque-ecrire-texte` `disque-lister` `disque-creer-dossier` `disque-supprimer-dossier` `disque-compter-lignes` `disque-modifie-le` `disque-est-vide` `disque-lire-json` `disque-ecrire-json` `disque-premieres-lignes` `disque-dernieres-lignes` `disque-remplacer-texte` `disque-taille-dossier` `disque-lister-recursif` `fichier-comparer` |

19 d'entre elles correspondent à des numéros du catalogue de 100 (`docs-100-commandes-systeme.md`, mis à jour) ; les 31 autres sont des compléments documentés dans une section « Extension v0.7.137 ». La commande n° 56 (`reseau-certificat`) reste volontairement non activée.

## Sécurité
- **Réseau** : `http`/`https` uniquement, identifiants dans l'adresse refusés, adresses loopback/privées/lien-local/réservées/multicast refusées par défaut (IPv4, IPv6 et formes IPv4 « mappées »), contrôle fait au moment de la connexion (pas de contournement par DNS rebinding), redirections jamais suivies, réponse limitée à 1 Mio (10 Mio pour `reseau-telecharger`, qui n'écrase jamais un fichier), durée bornée. `BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK=1` autorise les réseaux locaux sur un Bridge de confiance.
- **Fuites évitées** : `reseau-entetes` retire `set-cookie`, `reseau-proxy-lire` retire les identifiants, `reseau-interface-lister` n'expose pas les adresses matérielles.
- **Nouvelles permissions** : `network.info`, `network.read`, `network.write`, `network.download`, `security.check` (les autres réutilisent `workspace.*`, `system.info`, `data.transform`, `security.generate`).
- **Correction d'une faille existante** : le confinement au workspace ne comparait que le chemin écrit ; un **lien symbolique** créé dans le workspace et pointant ailleurs permettait de lire ou d'écrire hors du dossier autorisé. Les chemins sont maintenant résolus avec `realpath` (nouveau module `system-command-support.mjs`), ce qui protège aussi les 35 commandes précédentes. Les parcours récursifs ignorent les liens symboliques.
- `secret-masquer` ne révèle jamais plus de la moitié d'un secret ; `chaine-hachage`/`chaine-hmac` n'acceptent que sha256, sha384 et sha512.

## Architecture
- `bridge/system-command-support.mjs` (nouveau) : erreurs, arguments, confinement des chemins.
- `bridge/system-network.mjs` (nouveau) : requêtes http(s) bornées, test de port, interfaces locales, proxy, DNS.
- `bridge/system-commands-extra.mjs` (nouveau) : les 50 gestionnaires. `system-commands.mjs` y délègue.
- `bridge/system-command-definitions-extra.mjs` (nouveau) : métadonnées FR/EN/ES/SW, paramètres, permissions.
- `POST /api/system/execute` transmet maintenant `grantedPermissions` aux commandes (nécessaire à `permission-verifier`).
- `scripts/sync-system-command-registry.mjs` (nouveau) régénère `compiler/src/system-command-registry.json` depuis le registre du Bridge (`--check` pour vérifier) ; un test garantit que les deux catalogues sont identiques.
- Les paramètres du registre sont typés (`integer`, `json`, `string[]`) au lieu de tout déclarer en `string`.

## Vérification
- Bridge : nouveau fichier `bridge/tests/system-commands-extra.test.mjs` (24 tests : chaque commande, erreurs, permissions, serveur HTTP local, liens symboliques, détection d'adresses privées, vecteurs SHA-256/SHA-512/HMAC).
- Les suites complètes sont indiquées dans le message de livraison (Bridge, compilateur, Studio).

## Limites explicites
- Ces commandes sont des **commandes du Bridge** (API `/api/system/execute`, client `BerkiosSystemClient`). Comme annoncé en v0.7.127, elles ne sont **pas encore appelables directement depuis le code d'un composant BERKIOS CODE** ni disponibles dans l'application Flutter générée ; ce branchement reste à faire.
- Non testés ici : HTTPS vers un serveur réel (les tests utilisent un serveur HTTP local), délai d'expiration des requêtes lentes, comportement sous Windows (`systeme-charge` y renvoie des zéros, `terminal-valider-commande` refuse les antislashs).
- `terminal-valider-commande` valide seulement ; la liste blanche (`node npm npx git flutter dart python python3 pip berkios`) est volontairement courte. Les antislashs et les caractères `; & | < > \` $ ( ) { }` sont refusés, même entre guillemets.
- `systeme-pid`, `systeme-modele-processeur`, `reseau-nom-hote` et `reseau-ip-locale` exposent des informations sur la machine : elles ne sont accessibles qu'avec les permissions `system.info` / `network.info` accordées.
- `VERSION.txt` et les numéros de version des paquets n'ont pas été modifiés (l'archive d'origine en contient déjà de discordants).
