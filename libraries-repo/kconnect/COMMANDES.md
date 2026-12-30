# Commandes KConnect

14 commandes natives exécutées par le Bridge (domaine `connexion`). Fichier **généré** par `node scripts/generate-docs.mjs`. Un paramètre suffixé `?` est facultatif ; `options` accepte un objet ou son texte JSON.

Permissions : `connect.read`, `connect.manage`. `connect.manage` ouvre un port d'écoute sur le réseau local : ne l'accordez qu'aux applications de partage.

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `connect-version` | — | `string` | `connect.read` | Retourne la version de KConnect |
| `connect-etat` | — | `object` | `connect.read` | Résume l’état de KConnect (écoute, visibilité, appairage, voisins) |
| `connect-demarrer` | `options?` | `object` | `connect.manage` | Démarre l’écoute réseau local et la découverte (invisible par défaut) |
| `connect-arreter` | — | `object` | `connect.manage` | Arrête l’écoute réseau et la découverte |
| `connect-visibilite` | `visible` | `object` | `connect.manage` | Rend cet appareil visible ou invisible aux autres appareils du réseau |
| `connect-liaisons` | — | `object[]` | `connect.read` | Liste les interfaces réseau locales avec leur type estimé (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet) |
| `connect-liaison-instructions` | `type` | `object` | `connect.read` | Explique comment utiliser un type de liaison (wifi, ethernet, hotspot, wifi-direct, bluetooth) et ce que Berkios peut ou non faire |
| `connect-voisins` | — | `object[]` | `connect.read` | Liste les appareils découverts ou ajoutés sur le réseau local |
| `connect-rechercher` | `delayMs?` | `object[]` | `connect.manage` | Lance une recherche active et retourne les voisins trouvés |
| `connect-point-ajouter` | `adresse`, `port` | `object` | `connect.manage` | Ajoute un voisin à partir de son adresse IP et de son port (saisie manuelle ou QR code) |
| `connect-appairage-ouvrir` | `duration?` | `object` | `connect.manage` | Ouvre une fenêtre d’appairage pendant laquelle un voisin peut échanger sa carte avec cet appareil |
| `connect-appairage-fermer` | — | `object` | `connect.manage` | Ferme la fenêtre d’appairage |
| `connect-appairer` | `voisin` | `object` | `connect.manage` | Échange les cartes avec un voisin et retourne l’appareil avec son code à comparer |
| `connect-ping` | `appareil` | `object` | `connect.read` | Teste la joignabilité d’un appareil et mesure la latence en millisecondes |

## Options de `connect-demarrer`
`{ "port": 47600, "udp": 47601, "visible": false }` — `port` 0 = port libre choisi par le système. L'appareil est **invisible** tant que `visible` n'est pas vrai.

## Parcours type
1. Les deux appareils : `connect-demarrer`. Le receveur : `connect-visibilite vrai` et `connect-appairage-ouvrir`.
2. L'émetteur : `connect-rechercher` (ou `connect-point-ajouter ip port`), puis `connect-appairer voisin` → un **code à 6 chiffres**.
3. Sur l'autre appareil, `partage-appareil-lire` affiche le même code. Chacun le confirme avec `partage-appareil-confirmer`.
4. `partage-reception-activer` côté receveur, puis `partage-offre-envoyer` côté émetteur : les messages passent par KConnect, chiffrés (AES-256-GCM) pour les appareils vérifiés.
