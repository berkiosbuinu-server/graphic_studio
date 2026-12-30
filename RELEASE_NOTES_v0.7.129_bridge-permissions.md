# BERKIOS GRAPHIC v0.7.129 — exécution système via Bridge avec permissions

## Changements

- Ajout d'une politique centrale d'autorisation basée sur la permission déclarée au registre système.
- `/api/system/execute` exige désormais `grantedPermissions` et refuse par défaut si la permission requise n'a pas été accordée explicitement.
- Ajout de `bridge/system-command-client.mjs`, client asynchrone pour lister, résoudre et exécuter les commandes du Bridge avec jeton, délai maximal et erreurs structurées.
- Versions : compilateur BERKIOS CODE 0.8.5, Bridge 0.7.46.

## Exemple d'intégration Node/Studio

```js
import { BerkiosSystemClient } from './bridge/system-command-client.mjs';

const system = new BerkiosSystemClient({
  baseUrl: 'http://127.0.0.1:3000',
  token: bridgeToken,
  // Cette liste doit provenir d'un consentement explicite de l'utilisateur.
  permissions: ['workspace.read'],
});

const result = await system.execute('disque-lire-lignes', ['notes.txt']);
console.log(result.value);
```

## Sécurité et portée

- Le client n'enregistre pas et ne génère pas le jeton ; il doit recevoir celui obtenu par le mécanisme d'authentification existant du Bridge.
- La liste de permissions est une déclaration de consentement côté appelant ; l'interface Studio doit la présenter à l'utilisateur et ne pas la remplir automatiquement avec toutes les permissions.
- Les commandes fichier continuent de travailler dans le workspace du Bridge, pas dans un chemin arbitraire du système.
- Cette étape expose une API asynchrone utilisable par Studio/Bridge. Elle ne transforme pas les appels système en fonctions synchrones de BERKIOS Core et ne remplace pas les adaptateurs natifs pour chaque plateforme.
