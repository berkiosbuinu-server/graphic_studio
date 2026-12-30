// Génère FONCTIONS_EXCEL.md depuis le registre unique (source de vérité). Usage : node scripts/functions-doc.mjs [--write]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { functionCatalog, KNOWN_UNSUPPORTED } from '../src/function-registry.mjs';
import { formulaCapabilities } from '../src/formula-runtime.mjs';

const CATEGORIES = { math: 'Mathématiques et statistiques', conditional: 'Agrégats conditionnels', logic: 'Logique et information', text: 'Texte', lookup: 'Recherche et référence', date: 'Dates et heures' };
export function renderFunctionsDoc() {
  const catalog = functionCatalog();
  const caps = formulaCapabilities();
  const lines = ['# Fonctions Excel exécutées par BERKIOS', '',
    '> Fichier généré par `node scripts/functions-doc.mjs --write` depuis `src/function-registry.mjs`. Ne pas modifier à la main : un test vérifie qu\'il est à jour.', '',
    `Le traducteur, le moteur de calcul et le Studio partagent ce registre : **${catalog.length} fonctions**, toutes traduites ET exécutées. Une fonction absente d'ici n'est jamais présentée comme exécutable.`, ''];
  for (const [key, title] of Object.entries(CATEGORIES)) {
    const rows = catalog.filter(f => f.category === key);
    lines.push(`## ${title} (${rows.length})`, '', '| Excel | BERKIOS | Arguments | Description |', '|---|---|---|---|');
    for (const f of rows) lines.push(`| \`${f.excel}\` | \`${f.fr}\` | ${f.min}${f.max === f.min ? '' : `–${f.max === Infinity ? 'n' : f.max}`} | ${f.doc}${f.volatile ? ' *(volatile)*' : ''} |`);
    lines.push('');
  }
  lines.push('## Fonctions Excel reconnues mais NON exécutables', '', 'Elles sont traduites telles quelles, la cellule passe en `needs_review` avec un diagnostic ; aucune valeur n\'est inventée (la valeur calculée par Excel à l\'import est conservée).', '', '| Fonction | Raison |', '|---|---|');
  for (const { name, reason } of caps.knownNotExecutable) lines.push(`| \`${name}\` | ${reason} |`);
  lines.push('', 'Toute autre fonction inconnue reçoit le diagnostic `FORMULA_FUNCTION_UNSUPPORTED` (`reason: unknown-function`).', '',
    '## Syntaxe et sémantique', '', `- Opérateurs : ${caps.operators.map(o => `\`${o}\``).join(' ')} (priorités d'Excel : \`-2^2\` vaut 4).`, `- Références : ${caps.references.map(r => `\`${r}\``).join(', ')}.`, `- Valeurs d'erreur : ${caps.errors.map(e => `\`${e}\``).join(' ')} — stockées dans \`calculatedValue\` (texte) et \`calculationError\`.`, '- Références circulaires : `FORMULA_CIRCULAR_REFERENCE` (jamais résolues par itération).',
    '- Dépendance vers une cellule dont la fonction n\'est pas exécutable : la valeur Excel importée est utilisée ; vers une cellule circulaire ou invalide : la formule dépendante est aussi `needs_review`.', '',
    '## Limites connues', '', ...caps.limits.map(l => `- ${l}`), '- `TEXT` : formats numériques (`0`, `#`, `,`, `.`, `%`) et dates numériques ; séparateurs de format américains (`,` milliers, `.` décimales).', '- Compatibilité vérifiée par des résultats attendus d\'Excel écrits à la main (tests de conformité) et, pour les fonctions de la v0.7.168 initiale, par comparaison LibreOffice ; **pas de comparaison automatisée avec Microsoft Excel lui-même**.', '');
  return lines.join('\n');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'FONCTIONS_EXCEL.md');
  if (process.argv.includes('--write')) { fs.writeFileSync(out, renderFunctionsDoc(), 'utf8'); console.log(`Écrit : ${out}`); } else process.stdout.write(renderFunctionsDoc());
}
