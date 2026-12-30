# Signature Ed25519 du registre BERKIOS — v0.7.113

## Objectif

La publication signe le couple manifeste + reçu de fichiers avec Ed25519. Le reçu inclut les chemins, empreintes SHA-256 et tailles des fichiers. La signature et le contenu signé sont conservés avec chaque version immuable.

## Configuration serveur

Configurer les variables suivantes dans l'environnement du Bridge :

- `BERKIOS_PACKAGE_PUBLISH_TOKEN` : secret d'éditeur, distinct du jeton Bridge.
- `BERKIOS_PACKAGE_SIGNING_PRIVATE_KEY_FILE` : chemin du fichier PEM contenant la clé privée Ed25519.
- `BERKIOS_PACKAGE_SIGNING_PUBLIC_KEY_FILE` : chemin du fichier PEM contenant la clé publique correspondante.
- `BERKIOS_PUBLISHED_PACKAGES_DIR` : dossier persistant des paquets publiés.

La publication est refusée si les clés ne sont pas configurées. Protéger la clé privée avec des permissions strictes, sauvegarder la clé publique et ne jamais placer la clé privée dans le Studio, les paquets, Git ou l'archive de distribution.

Pour générer une paire de clés avec Node.js :

```js
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
writeFileSync('berkios-package-private.pem', privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
writeFileSync('berkios-package-public.pem', publicKey.export({ type: 'spki', format: 'pem' }));
```

Exécuter ce script dans un environnement sécurisé et transférer les clés vers le serveur par un canal protégé. Ne pas générer une nouvelle paire à chaque redémarrage.

## Vérification

Le Bridge refuse un téléchargement si la signature Ed25519, l'empreinte de la clé, le manifeste ou le reçu ne concordent pas. Pour vérifier indépendamment un JSON de téléchargement enregistré (`download.json`), utiliser la clé publique obtenue par un canal de confiance :

```bash
node bridge/scripts/verify-published-package.mjs download.json berkios-package-public.pem
```

Le vérificateur contrôle la signature, l'identité du contenu signé, les empreintes SHA-256 et les tailles de tous les fichiers. La clé publique doit être approuvée/pinnée hors bande : une clé reçue uniquement depuis la même réponse distante ne constitue pas une racine de confiance.

## Limites connues

- Le téléchargement et le Bridge vérifient la signature ; l'installation depuis le catalogue visuel n'est pas encore raccordée à ce vérificateur. Ne pas présenter l'installation directe distante comme terminée.
- Le format signé est `berkios-signed-package/1`. Toute évolution du format doit être versionnée.
- Prévoir la rotation des clés, révocation et identifiant d'éditeur avant une distribution publique à grande échelle.
- La version n'est pas déployée sur `dev.berkios.online` par cette archive.
