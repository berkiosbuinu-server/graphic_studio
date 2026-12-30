# Commandes KPartage

36 commandes natives exécutées par le Bridge (domaine `partage`). Fichier **généré** par `node scripts/generate-docs.mjs` depuis `src/commands.mjs`. Un paramètre suffixé `?` est facultatif. Les paramètres JSON (`items`, `options`, `carte`) acceptent un objet ou son texte JSON.

Permissions à accorder explicitement : `share.read`, `share.send`, `share.receive`, `share.manage`, `share.simulate`.
`share.simulate` ne doit jamais être accordée à une application en production.

## Informations

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-version` | — | `string` | `share.read` | Retourne la version de KPartage |
| `partage-identite` | — | `object` | `share.read` | Retourne la carte d’identité de cet appareil (à transmettre pour l’appairage) |
| `partage-etat` | — | `object` | `share.read` | Résume l’état du partage (réception, appareils, offres) |
| `partage-nom-definir` | `nom` | `object` | `share.manage` | Définit le nom affiché de cet appareil |

## Réception

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-reception-activer` | `mode?` | `object` | `share.receive` | Active la réception (tous les appareils ou favoris uniquement) |
| `partage-reception-desactiver` | — | `object` | `share.receive` | Désactive la réception |
| `partage-reception-mode` | — | `string` | `share.read` | Retourne le mode de réception (inactif, favoris, tous) |

## Éléments à partager

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-element-fichier` | `chemin` | `object` | `share.send` | Prépare un fichier du workspace à partager (nom, taille, SHA-256) |
| `partage-element-dossier` | `chemin` | `object` | `share.send` | Prépare un dossier du workspace à partager (liste des fichiers et empreintes) |
| `partage-element-texte` | `texte` | `object` | `share.send` | Prépare un texte à partager (256 Kio maximum) |
| `partage-element-presse-papiers` | `texte` | `object` | `share.send` | Prépare le contenu texte du presse-papiers à partager |
| `partage-element-application` | `chemin`, `options?` | `object` | `share.send` | Prépare un paquet d’application (apk, exe, msi, dmg, deb…) à partager |

## Offres envoyées

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-offre-creer` | `items`, `options?` | `object` | `share.send` | Crée une offre de partage à partir d’éléments préparés |
| `partage-offre-envoyer` | `offre`, `appareil?` | `object` | `share.send` | Envoie une offre à un appareil appairé |
| `partage-offre-annuler` | `offre` | `object` | `share.send` | Annule une offre envoyée |
| `partage-offre-lire` | `offre` | `object|null` | `share.read` | Lit une offre envoyée (statut, éléments) ou null |
| `partage-offres-lister` | `statut?` | `object[]` | `share.read` | Liste les offres envoyées, de la plus récente à la plus ancienne |

## Offres reçues

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-recu-lister` | `statut?` | `object[]` | `share.read` | Liste les offres reçues, de la plus récente à la plus ancienne |
| `partage-recu-accepter` | `offre`, `destination?` | `object` | `share.receive` | Accepte une offre reçue et prépare sa destination (sans écraser) |
| `partage-recu-refuser` | `offre`, `raison?` | `object` | `share.receive` | Refuse une offre reçue |
| `partage-recu-textes` | `offre` | `object[]` | `share.receive` | Retourne les textes et contenus de presse-papiers d’une offre reçue |
| `partage-recu-element-terminer` | `offre`, `element`, `chemin?` | `object` | `share.receive` | Signale qu’un élément accepté est arrivé et vérifie sa taille et son SHA-256 |

## Appareils et appairage

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-appareil-enregistrer` | `carte` | `object` | `share.manage` | Enregistre la carte d’un appareil et retourne son code d’appairage à comparer |
| `partage-appareil-lire` | `appareil` | `object` | `share.read` | Lit un appareil connu, avec son code d’appairage s’il n’est pas encore vérifié |
| `partage-appareil-confirmer` | `appareil`, `code` | `object` | `share.manage` | Confirme l’appairage avec le code affiché sur l’autre appareil |
| `partage-appareil-oublier` | `appareil` | `boolean` | `share.manage` | Oublie un appareil (supprime son appairage) |
| `partage-appareil-bloquer` | `appareil`, `bloquer?` | `object` | `share.manage` | Bloque ou débloque un appareil |
| `partage-appareils-lister` | `filtre?` | `object[]` | `share.read` | Liste les appareils connus (tous, verifies, favoris, bloques) |

## Favoris

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-favori-ajouter` | `appareil` | `object` | `share.manage` | Ajoute un appareil vérifié aux favoris |
| `partage-favori-retirer` | `appareil` | `object` | `share.manage` | Retire un appareil des favoris |
| `partage-favoris-lister` | — | `object[]` | `share.read` | Liste les appareils favoris |

## Historique et maintenance

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-historique-lister` | `limit?`, `evenement?` | `object[]` | `share.read` | Liste l’historique du partage, du plus récent au plus ancien |
| `partage-historique-effacer` | — | `integer` | `share.manage` | Efface l’historique du partage et retourne le nombre d’entrées supprimées |
| `partage-purger` | — | `object` | `share.manage` | Expire les offres périmées et nettoie les éléments et offres terminées anciennes |

## Appareils simulés (développement)

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `partage-simulation-creer` | `nom`, `options?` | `object` | `share.simulate` | Crée un appareil de test appairé qui répond automatiquement (développement) |
| `partage-simulation-envoyer` | `appareil`, `items` | `object` | `share.simulate` | Fait envoyer du texte par un appareil de test vers cet appareil (développement) |

## Formes des résultats

- Appareil : `{ id, nom, plateforme, cle, empreinte, confiance: 'verifie'|'non-verifie'|'inconnu', favori, bloque, ajouteLe, vuLe }` (+ `codeAppairage` à l'enregistrement).
- Offre : `{ id, sens, statut, vers | de, message, elements[], taille, creeLe, expireLe, … }`. Un élément reçu porte `statut` (`en-attente`, `recu`, `corrompu`, `echec`) et `cible` (chemin relatif au workspace).
- `partage-offre-envoyer` ajoute `livree` et `livraison.code` (`reception_inactive`, `expediteur_non_favori`, `expediteur_bloque`, `hors_ligne`, `aucun_transport`…) ; l'offre reste alors `en-file` et peut être renvoyée.
- Codes d'erreur stables : `chemin_hors_workspace`, `appareil_inconnu`, `appareil_non_verifie`, `appairage_verrouille`, `offre_expiree`, `etat_invalide`, `element_modifie`, `texte_trop_gros`, `carte_invalide`, `mode_invalide`…

## Où est conservé l'état

Hors du workspace, par dossier de travail : `BERKIOS_KPARTAGE_HOME`, sinon `%LOCALAPPDATA%\BerkiosKPartage` (Windows) ou `~/.berkios/kpartage`. Il contient la clé privée de l'appareil et les clés de lien : à ne jamais copier ni publier. Les fichiers reçus arrivent dans `<workspace>/partage-recus/<nom de l'expéditeur>/` (ou la destination choisie), sans jamais écraser.
