#!/usr/bin/env node
/** Génère COMMANDES.md depuis src/commands.mjs. Usage : node scripts/generate-docs.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { COMMANDS, PERMISSIONS } from '../src/commands.mjs';

const GROUPS = [
  ['Livre', /^compta-(version|etat|initialiser)$/],
  ['Plan comptable', /^compta-comptes?-/],
  ['Journaux', /^compta-journal-ajouter$|^compta-journaux-lister$/],
  ['Exercices et clôture', /^compta-(exercices?-|periode-)/],
  ['Écritures', /^compta-ecritures?-/],
  ['Lettrage', /^compta-(lettrer|delettrer)$/],
  ['États', /^compta-(grand-livre|balance|journal-lire|solde|resultat|bilan|verifier)$/],
  ['Calculs et générateurs d’écritures', /^compta-(tva-|amortissement-|facture-|reglement-|paie-|dotation-)/],
  ['Sauvegarde et exports', /^compta-(exporter|importer|export-csv)$/],
];
let md = `# Commandes comptaLib

${COMMANDS.length} commandes natives exécutées par le Bridge (domaine \`compta\`). Fichier **généré** par \`node scripts/generate-docs.mjs\` depuis \`src/commands.mjs\`. Un paramètre suffixé \`?\` est facultatif. Les paramètres JSON (\`ecriture\`, \`options\`, \`filtre\`, \`lignes\`, \`donnees\`) acceptent un objet ou son texte JSON.

Permissions à accorder explicitement : ${PERMISSIONS.map((p) => `\`${p}\``).join(', ')}.
Les générateurs (\`compta-*-generer\`) ne font que **proposer** une écriture (permission \`compta.read\`) ; elle n'entre dans le livre que lorsqu'on la passe à \`compta-ecriture-saisir\`.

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
md += `## Formes des paramètres

- **Écriture** : \`{ journal, date, libelle, piece?, brouillon?, lignes: [{ compte, debit | credit, libelle?, tiers? }] }\`. Dates \`AAAA-MM-JJ\`, montants en texte ou nombre (« 1234.50 », « 1234,50 »). Chaque ligne porte soit un débit, soit un crédit, strictement positif.
- **Options de période** (états) : \`{ du?, au?, exercice? }\`. Sans option : le dernier exercice. Une période commençant au milieu d'un exercice reprend le report depuis le début de l'exercice.
- **Facture** : \`{ sens: 'vente'|'achat', date, ht, tauxTva?, tiers?, piece?, avoir?, compteTiers?, compteHt?, compteTva?, journal? }\`.
- **Règlement** : \`{ sens: 'encaissement'|'decaissement', date, montant, tiers?, piece?, compteTresorerie?, compteTiers?, journal? }\`.
- **Paie** : un bulletin \`{ date, brut, cotisation_salariale | cotisationSalariale, impot, retenues, net, cotisation_patronale | cotisationPatronale, inpp, periode?, compteInpp? }\` (les champs des bulletins de l'exemple « paie enseignants » sont reconnus tels quels) ou \`{ date, bulletins: [...] }\` pour une écriture agrégée. Contrôle : brut = cotisation salariale + impôt + retenues + net.
- **Amortissement** : \`{ valeur, dureeAnnees, miseEnService, valeurResiduelle?, methode?: 'lineaire'|'degressif', coefficient? }\`. Le coefficient dégressif est **obligatoire** (il dépend de la règle fiscale applicable). Calcul en jours 30/360, prorata temporis la première année.
- **Lettrage** : références de lignes \`E000001:2\` (identifiant d'écriture : numéro de ligne à partir de 1), fournies par \`compta-grand-livre\` (champ \`ref\`).
- **Clôture** : options \`{ journal?: 'OD', journalAn?: 'AN', prochain?: { debut, fin, id? } }\`.

## Codes d'erreur stables

\`argument_invalide\`, \`argument_manquant\`, \`montant_invalide\`, \`montant_trop_grand\`, \`taux_invalide\`, \`date_invalide\`, \`compte_invalide\`, \`compte_inconnu\`, \`compte_existant\`, \`compte_utilise\`, \`journal_invalide\`, \`journal_inconnu\`, \`journal_existant\`, \`ecriture_invalide\`, \`ligne_invalide\`, \`ecriture_desequilibree\`, \`ecriture_validee\`, \`ecriture_inconnue\`, \`deja_extournee\`, \`etat_invalide\`, \`hors_exercice\`, \`exercice_clos\`, \`exercice_inconnu\`, \`exercice_existant\`, \`exercice_chevauche\`, \`exercice_invalide\`, \`exercice_precedent_ouvert\`, \`brouillons_en_attente\`, \`periode_verrouillee\`, \`verrou_recul\`, \`lettrage_invalide\`, \`lettrage_desequilibre\`, \`lettrage_inconnu\`, \`paie_desequilibree\`, \`paie_incomplete\`, \`import_invalide\`, \`import_incoherent\`, \`command_unavailable\`, \`invalid_arguments\`.

## Où est conservé l'état

comptaLib garde le livre **en mémoire** et n'écrit aucun fichier. La persistance est à la charge de l'appelant : \`compta-exporter\` produit une sauvegarde JSON, \`compta-importer\` la restaure (refus complet si l'intégrité n'est pas parfaite).
`;
const target = new URL('../COMMANDES.md', import.meta.url);
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(target, 'utf8'); } catch {}
  if (cur !== md) { console.error('✗ COMMANDES.md à régénérer : node scripts/generate-docs.mjs'); process.exit(1); }
  console.log('✓ COMMANDES.md à jour');
} else { writeFileSync(target, md); console.log('✓ COMMANDES.md écrit'); }
