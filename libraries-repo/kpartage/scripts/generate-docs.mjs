#!/usr/bin/env node
/** Génère COMMANDES.md depuis src/commands.mjs. Usage : node scripts/generate-docs.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { COMMANDS, PERMISSIONS } from '../src/commands.mjs';

const GROUPS = [
  ['Informations', /^partage-(version|identite|etat|nom-definir)$/],
  ['Réception', /^partage-reception-/],
  ['Éléments à partager', /^partage-element-/],
  ['Offres envoyées', /^partage-offres?-/],
  ['Offres reçues', /^partage-recu-/],
  ['Appareils et appairage', /^partage-appareils?-/],
  ['Favoris', /^partage-favoris?-/],
  ['Historique et maintenance', /^partage-(historique|purger)/],
  ['Appareils simulés (développement)', /^partage-simulation-/],
];
let md = `# Commandes KPartage

${COMMANDS.length} commandes natives exécutées par le Bridge (domaine \`partage\`). Fichier **généré** par \`node scripts/generate-docs.mjs\` depuis \`src/commands.mjs\`. Un paramètre suffixé \`?\` est facultatif. Les paramètres JSON (\`items\`, \`options\`, \`carte\`) acceptent un objet ou son texte JSON.

Permissions à accorder explicitement : ${PERMISSIONS.map((p) => `\`${p}\``).join(', ')}.
\`share.simulate\` ne doit jamais être accordée à une application en production.

`;
for (const [title, re] of GROUPS) {
  const list = COMMANDS.filter((c) => re.test(c.id));
  if (!list.length) continue;
  md += `## ${title}\n\n| Commande | Paramètres | Retour | Permission | Description |\n|---|---|---|---|---|\n`;
  for (const c of list) md += `| \`${c.id}\` | ${c.parameters.map((p) => `\`${p}\``).join(', ') || '—'} | \`${c.returns}\` | \`${c.permission}\` | ${c.labels.fr} |\n`;
  md += '\n';
}
const covered = new Set(GROUPS.flatMap(([, re]) => COMMANDS.filter((c) => re.test(c.id)).map((c) => c.id)));
const missing = COMMANDS.filter((c) => !covered.has(c.id));
if (missing.length) { console.error('Commandes sans groupe :', missing.map((c) => c.id).join(', ')); process.exit(1); }
md += `## Formes des résultats

- Appareil : \`{ id, nom, plateforme, cle, empreinte, confiance: 'verifie'|'non-verifie'|'inconnu', favori, bloque, ajouteLe, vuLe }\` (+ \`codeAppairage\` à l'enregistrement).
- Offre : \`{ id, sens, statut, vers | de, message, elements[], taille, creeLe, expireLe, … }\`. Un élément reçu porte \`statut\` (\`en-attente\`, \`recu\`, \`corrompu\`, \`echec\`) et \`cible\` (chemin relatif au workspace).
- \`partage-offre-envoyer\` ajoute \`livree\` et \`livraison.code\` (\`reception_inactive\`, \`expediteur_non_favori\`, \`expediteur_bloque\`, \`hors_ligne\`, \`aucun_transport\`…) ; l'offre reste alors \`en-file\` et peut être renvoyée.
- Codes d'erreur stables : \`chemin_hors_workspace\`, \`appareil_inconnu\`, \`appareil_non_verifie\`, \`appairage_verrouille\`, \`offre_expiree\`, \`etat_invalide\`, \`element_modifie\`, \`texte_trop_gros\`, \`carte_invalide\`, \`mode_invalide\`…

## Où est conservé l'état

Hors du workspace, par dossier de travail : \`BERKIOS_KPARTAGE_HOME\`, sinon \`%LOCALAPPDATA%\\BerkiosKPartage\` (Windows) ou \`~/.berkios/kpartage\`. Il contient la clé privée de l'appareil et les clés de lien : à ne jamais copier ni publier. Les fichiers reçus arrivent dans \`<workspace>/partage-recus/<nom de l'expéditeur>/\` (ou la destination choisie), sans jamais écraser.
`;
const target = new URL('../COMMANDES.md', import.meta.url);
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(target, 'utf8'); } catch {}
  if (cur !== md) { console.error('✗ COMMANDES.md à régénérer : node scripts/generate-docs.mjs'); process.exit(1); }
  console.log('✓ COMMANDES.md à jour');
} else { writeFileSync(target, md); console.log('✓ COMMANDES.md écrit'); }
