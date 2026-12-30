# Commandes ftpLab

19 commandes natives exécutées par le Bridge (domaine `ftp`). Fichier **généré** par `node scripts/generate-docs.mjs`. Un paramètre suffixé `?` est facultatif ; `options` accepte un objet ou son texte JSON.

Permissions : `ftp.connect`, `ftp.read`, `ftp.write`.
- `ftp.connect` : ouvrir et fermer des sessions (le mot de passe est transmis au serveur choisi).
- `ftp.read` : lister, lire, mesurer, **télécharger** (écrit un fichier dans le dossier de travail).
- `ftp.write` : **téléverser**, écrire, créer, renommer, supprimer sur le serveur.

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `ftp-version` | — | `string` | `ftp.read` | Retourne la version de ftpLab |
| `ftp-connecter` | `hote`, `utilisateur?`, `mot-de-passe?`, `options?` | `object` | `ftp.connect` | Ouvre une session FTP/FTPS (TLS explicite par défaut) et retourne son identifiant |
| `ftp-deconnecter` | `session` | `object` | `ftp.connect` | Ferme une session FTP |
| `ftp-sessions` | — | `object[]` | `ftp.read` | Liste les sessions FTP ouvertes |
| `ftp-etat` | `session` | `object` | `ftp.read` | Décrit une session FTP (hôte, chiffrement, répertoire courant) |
| `ftp-ping` | `session` | `object` | `ftp.read` | Teste la session (NOOP) et mesure la latence en millisecondes |
| `ftp-repertoire` | `session` | `string` | `ftp.read` | Retourne le répertoire distant courant |
| `ftp-aller-a` | `session`, `chemin` | `string` | `ftp.read` | Change le répertoire distant courant et retourne le nouveau |
| `ftp-lister` | `session`, `chemin?` | `object[]` | `ftp.read` | Liste un répertoire distant (nom, type, taille, date) |
| `ftp-taille` | `session`, `chemin` | `integer` | `ftp.read` | Retourne la taille d’un fichier distant en octets |
| `ftp-modifie-le` | `session`, `chemin` | `string` | `ftp.read` | Retourne la date de modification (ISO, UTC) d’un fichier distant |
| `ftp-telecharger` | `session`, `distant`, `local`, `options?` | `object` | `ftp.read` | Télécharge un fichier distant vers le dossier de travail (refuse d’écraser sauf option) |
| `ftp-lire-texte` | `session`, `distant` | `string` | `ftp.read` | Lit un fichier texte distant (1 Mio maximum) |
| `ftp-televerser` | `session`, `local`, `distant` | `object` | `ftp.write` | Envoie un fichier du dossier de travail vers le serveur |
| `ftp-ecrire-texte` | `session`, `distant`, `texte` | `object` | `ftp.write` | Écrit un texte dans un fichier distant (1 Mio maximum) |
| `ftp-creer-dossier` | `session`, `chemin` | `string` | `ftp.write` | Crée un dossier distant |
| `ftp-supprimer` | `session`, `chemin` | `object` | `ftp.write` | Supprime un fichier distant |
| `ftp-supprimer-dossier` | `session`, `chemin` | `object` | `ftp.write` | Supprime un dossier distant vide |
| `ftp-renommer` | `session`, `ancien`, `nouveau` | `object` | `ftp.write` | Renomme ou déplace un fichier ou dossier distant |

## Options de `ftp-connecter`
`{ "port": 21, "securite": "explicite", "verifierCertificat": true, "timeoutMs": 15000 }`

| Option | Défaut | Effet |
|---|---|---|
| `securite` | `explicite` | `explicite` : FTP + `AUTH TLS` (port 21) ; `implicite` : TLS dès la connexion (port 990) ; `aucune` : **en clair**, à n'utiliser que sur un réseau de confiance |
| `port` | 21 (990 en implicite) | 1 à 65535 |
| `verifierCertificat` | `true` | `false` accepte un certificat auto-signé ou expiré (le chiffrement reste actif, mais le serveur n'est plus authentifié) |
| `timeoutMs` | 15000 | 500 à 120000, délai de connexion, de réponse et d'inactivité d'un transfert |

Sans `utilisateur`, la connexion est **anonyme** (`anonymous`). Le mot de passe n'est jamais renvoyé ni repris dans les erreurs.

## Option de `ftp-telecharger`
`{ "ecraser": false }` — par défaut, un fichier local existant n'est pas remplacé (erreur `fichier_existe`).

## Exemple (appel du Bridge)
```js
const s = (await executeSystemCommand('ftp-connecter', ['ftp.exemple.org', 'alice', motDePasse], { root })).value;
await executeSystemCommand('ftp-lister', [s.session], { root });
await executeSystemCommand('ftp-telecharger', [s.session, '/rapports/2026.pdf', 'rapport.pdf'], { root });
await executeSystemCommand('ftp-televerser', [s.session, 'export.csv', '/depot/export.csv'], { root });
await executeSystemCommand('ftp-deconnecter', [s.session], { root });
```
Les appels exigent les permissions `ftp.connect`, `ftp.read` et `ftp.write` correspondantes (voir le tableau).
