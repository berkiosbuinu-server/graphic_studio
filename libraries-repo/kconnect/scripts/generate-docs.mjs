#!/usr/bin/env node
/** Génère COMMANDES.md depuis src/commands.mjs. Usage : node scripts/generate-docs.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { COMMANDS, PERMISSIONS } from '../src/commands.mjs';

let md = `# Commandes KConnect

${COMMANDS.length} commandes natives exécutées par le Bridge (domaine \`connexion\`). Fichier **généré** par \`node scripts/generate-docs.mjs\`. Un paramètre suffixé \`?\` est facultatif ; \`options\` accepte un objet ou son texte JSON.

Permissions : ${PERMISSIONS.map((p) => `\`${p}\``).join(', ')}. \`connect.manage\` ouvre un port d'écoute sur le réseau local : ne l'accordez qu'aux applications de partage.

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
${COMMANDS.map((c) => `| \`${c.id}\` | ${c.parameters.map((p) => `\`${p}\``).join(', ') || '—'} | \`${c.returns}\` | \`${c.permission}\` | ${c.labels.fr} |`).join('\n')}

## Options de \`connect-demarrer\`
\`{ "port": 47600, "udp": 47601, "visible": false }\` — \`port\` 0 = port libre choisi par le système. L'appareil est **invisible** tant que \`visible\` n'est pas vrai.

## Parcours type
1. Les deux appareils : \`connect-demarrer\`. Le receveur : \`connect-visibilite vrai\` et \`connect-appairage-ouvrir\`.
2. L'émetteur : \`connect-rechercher\` (ou \`connect-point-ajouter ip port\`), puis \`connect-appairer voisin\` → un **code à 6 chiffres**.
3. Sur l'autre appareil, \`partage-appareil-lire\` affiche le même code. Chacun le confirme avec \`partage-appareil-confirmer\`.
4. \`partage-reception-activer\` côté receveur, puis \`partage-offre-envoyer\` côté émetteur : les messages passent par KConnect, chiffrés (AES-256-GCM) pour les appareils vérifiés.
`;
const target = new URL('../COMMANDES.md', import.meta.url);
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(target, 'utf8'); } catch {}
  if (cur !== md) { console.error('✗ COMMANDES.md à régénérer'); process.exit(1); }
  console.log('✓ COMMANDES.md à jour');
} else { writeFileSync(target, md); console.log('✓ COMMANDES.md écrit'); }
