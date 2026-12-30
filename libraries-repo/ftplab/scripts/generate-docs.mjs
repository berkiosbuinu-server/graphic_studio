#!/usr/bin/env node
/** Génère COMMANDES.md depuis src/commands.mjs. Usage : node scripts/generate-docs.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { COMMANDS, PERMISSIONS } from '../src/commands.mjs';

const md = `# Commandes ftpLab

${COMMANDS.length} commandes natives exécutées par le Bridge (domaine \`ftp\`). Fichier **généré** par \`node scripts/generate-docs.mjs\`. Un paramètre suffixé \`?\` est facultatif ; \`options\` accepte un objet ou son texte JSON.

Permissions : ${PERMISSIONS.map((p) => `\`${p}\``).join(', ')}.
- \`ftp.connect\` : ouvrir et fermer des sessions (le mot de passe est transmis au serveur choisi).
- \`ftp.read\` : lister, lire, mesurer, **télécharger** (écrit un fichier dans le dossier de travail).
- \`ftp.write\` : **téléverser**, écrire, créer, renommer, supprimer sur le serveur.

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
${COMMANDS.map((c) => `| \`${c.id}\` | ${c.parameters.map((p) => `\`${p}\``).join(', ') || '—'} | \`${c.returns}\` | \`${c.permission}\` | ${c.labels.fr} |`).join('\n')}

## Options de \`ftp-connecter\`
\`{ "port": 21, "securite": "explicite", "verifierCertificat": true, "timeoutMs": 15000 }\`

| Option | Défaut | Effet |
|---|---|---|
| \`securite\` | \`explicite\` | \`explicite\` : FTP + \`AUTH TLS\` (port 21) ; \`implicite\` : TLS dès la connexion (port 990) ; \`aucune\` : **en clair**, à n'utiliser que sur un réseau de confiance |
| \`port\` | 21 (990 en implicite) | 1 à 65535 |
| \`verifierCertificat\` | \`true\` | \`false\` accepte un certificat auto-signé ou expiré (le chiffrement reste actif, mais le serveur n'est plus authentifié) |
| \`timeoutMs\` | 15000 | 500 à 120000, délai de connexion, de réponse et d'inactivité d'un transfert |

Sans \`utilisateur\`, la connexion est **anonyme** (\`anonymous\`). Le mot de passe n'est jamais renvoyé ni repris dans les erreurs.

## Option de \`ftp-telecharger\`
\`{ "ecraser": false }\` — par défaut, un fichier local existant n'est pas remplacé (erreur \`fichier_existe\`).

## Exemple (appel du Bridge)
\`\`\`js
const s = (await executeSystemCommand('ftp-connecter', ['ftp.exemple.org', 'alice', motDePasse], { root })).value;
await executeSystemCommand('ftp-lister', [s.session], { root });
await executeSystemCommand('ftp-telecharger', [s.session, '/rapports/2026.pdf', 'rapport.pdf'], { root });
await executeSystemCommand('ftp-televerser', [s.session, 'export.csv', '/depot/export.csv'], { root });
await executeSystemCommand('ftp-deconnecter', [s.session], { root });
\`\`\`
Les appels exigent les permissions \`ftp.connect\`, \`ftp.read\` et \`ftp.write\` correspondantes (voir le tableau).
`;
const target = new URL('../COMMANDES.md', import.meta.url);
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(target, 'utf8'); } catch {}
  if (cur !== md) { console.error('✗ COMMANDES.md à régénérer'); process.exit(1); }
  console.log('✓ COMMANDES.md à jour');
} else { writeFileSync(target, md); console.log('✓ COMMANDES.md écrit'); }
