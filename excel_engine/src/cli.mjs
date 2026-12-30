#!/usr/bin/env node
import path from 'node:path';
import { convertWorkbook } from './converter.mjs';

const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node src/cli.mjs <classeur.xlsx|xlsm|xls> [sortie.berkios.json] [--vba module.bas] [--frm formulaire.frm] [--linked classeur_lie.xlsx] [--keep-original=auto|sidecar|embed|none] [--no-vba-extract] [--navigation=auto|manual]');
  console.log('--linked (répétable) : classeur référencé par des formules [n]Feuille!A1 ; ses valeurs sont intégrées au projet (sinon le cache Excel est utilisé).');
  console.log('--keep-original : conservation de l’archive .xlsx/.xlsm d’origine (auto : copie « .source » à côté du projet si des éléments VBA/graphiques/ActiveX/dessins ne sont pas encore reproduits).');
  console.log('--navigation : auto (défaut) ajoute une barre latérale de navigation à chaque interface-feuille ; manual n’injecte rien : chaque feuille garde sa mise en page d’origine (images, boutons, tableaux à leur position réelle) et la navigation vient des boutons du classeur.');
  console.log('--no-vba-extract : n’extrait pas les modules de xl/vbaProject.bin (extraits par défaut pour .xlsm ; --vba d’un module de même nom est prioritaire).');
  console.log('Les macros ne sont jamais exécutées : seul leur texte source est lu et traduit en candidats à valider.');
  process.exit(args.length ? 0 : 2);
}
let preserveOriginal, extractVba = true, navigation = 'auto';
const positional = [], vbaSources = [], userFormSources = [], linkedWorkbooks = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--vba') {
    if (!args[i + 1]) { console.error('Valeur manquante après --vba'); process.exit(2); }
    vbaSources.push(path.resolve(args[++i]));
  } else if (args[i] === '--linked') {
    if (!args[i + 1]) { console.error('Valeur manquante après --linked'); process.exit(2); }
    linkedWorkbooks.push(path.resolve(args[++i]));
  } else if (args[i] === '--frm') {
    if (!args[i + 1]) { console.error('Valeur manquante après --frm'); process.exit(2); }
    userFormSources.push(path.resolve(args[++i]));
  } else if (args[i].startsWith('--navigation')) {
    const value = args[i].includes('=') ? args[i].split('=')[1] : args[++i];
    if (!['auto', 'manual'].includes(String(value))) { console.error('Valeur invalide pour --navigation (auto, manual).'); process.exit(2); }
    navigation = value;
  } else if (args[i] === '--no-vba-extract') {
    extractVba = false;
  } else if (args[i].startsWith('--keep-original')) {
    preserveOriginal = args[i].includes('=') ? args[i].split('=')[1] : 'sidecar';
    if (!['auto', 'sidecar', 'embed', 'none'].includes(preserveOriginal)) { console.error('Valeur invalide pour --keep-original (auto, sidecar, embed, none).'); process.exit(2); }
  } else positional.push(args[i]);
}
const [input, output] = positional;
if (!input) { console.error('Classeur source manquant.'); process.exit(2); }
try {
  const result = convertWorkbook(input, { output, vbaSources, userFormSources, linkedWorkbooks, extractVba, navigation, ...(preserveOriginal ? { preserveOriginal } : {}) });
  console.log(`Projet créé : ${result.outputPath}`);
  console.log(`Navigation : ${navigation === 'manual' ? 'manuelle (sans barre latérale, interface telle qu’importée)' : 'automatique (barre latérale)'}`);
  console.log(`Interfaces : ${result.summary.interfaces} | modèles de données : ${result.summary.models} | UserForms : ${userFormSources.length}`);
  console.log(`Feuilles : ${result.summary.sheets} | cellules : ${result.summary.cells} | formules : ${result.summary.formulas} | diagnostics : ${result.summary.diagnostics}`);
  const links = result.project.excelTranslation.externalLinks;
  if (links) console.log(`Classeurs liés : ${links.workbooks.length} (${links.workbooks.map(w => `${w.fileName} [${w.source}]`).join(', ')}) | non résolus : ${links.unresolved.length}`);
  const coverage = result.project.excelPackage?.coverage;
  if (coverage && Object.keys(coverage).length) console.log(`Couverture : ${Object.entries(coverage).map(([k, v]) => `${k}=${v.found} (${v.status})`).join(', ')}`);
  const original = result.project.excelImport.original;
  if (original.storage !== 'none') console.log(`Archive d’origine conservée : ${original.storage}${original.sidecarFile ? ` → ${original.sidecarFile}` : ''}`);
  const vba = result.project.excelImport.vbaProject;
  if (vba) console.log(`Projet VBA « ${vba.projectName ?? '?'} » : ${vba.modules.length} module(s) lus dans vbaProject.bin, ${vba.translated} avec code${vba.locked ? ' | verrouillé dans Excel (source lue)' : ''}${vba.complete ? '' : ' | extraction incomplète (voir diagnostics)'}`);
  console.log(`Modules VBA traduits : ${result.project.excelTranslation.macros.length} | événements détectés : ${result.project.events.length}`);
} catch (error) {
  console.error(`Échec de conversion : ${error.message}`);
  process.exitCode = 1;
}
