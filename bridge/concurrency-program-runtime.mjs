/** Exécuteur de programmes BERKIOS .berkios dédiés à la concurrence.
 * Format déclaratif JSON, sans eval ni exécution de code arbitraire.
 */
import { executeSystemCommand } from './system-commands.mjs';

export const CONCURRENCY_COMMANDS = Object.freeze([
  'async-executer', 'await-resultat', 'promesse-creer', 'promesse-attendre',
  'tache-lancer', 'tache-annuler', 'parallele-executer', 'verrou-acquerir',
  'verrou-liberer', 'semaphore', 'atomique-incrementer', 'file-attente-creer',
  'file-attente-ajouter', 'file-attente-traiter', 'evenement-emettre',
  'evenement-ecouter', 'debounce', 'throttle',
]);
const ID_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const REF_RE = /^\$\{([A-Za-z_][A-Za-z0-9_-]{0,63})(?:\.([A-Za-z_][A-Za-z0-9_]*))?\}$/;

function resolveValue(value, variables, depth = 0) {
  if (depth > 32) throw new TypeError('Imbrication de valeurs trop profonde.');
  if (typeof value === 'string') {
    const match = REF_RE.exec(value);
    if (match) {
      if (!Object.hasOwn(variables, match[1])) throw new TypeError(`Référence inconnue : ${match[1]}`);
      let found = variables[match[1]];
      if (match[2]) {
        if (found === null || typeof found !== 'object' || !Object.hasOwn(found, match[2])) throw new TypeError(`Propriété inconnue : ${value}`);
        found = found[match[2]];
      }
      return found;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(v => resolveValue(v, variables, depth + 1));
  if (value && typeof value === 'object') {
    const out = Object.create(null);
    for (const [key, item] of Object.entries(value)) out[key] = resolveValue(item, variables, depth + 1);
    return out;
  }
  return value;
}

export async function runConcurrencyProgram(program, options = {}) {
  if (!program || typeof program !== 'object' || Array.isArray(program) || program.formatVersion !== 1 || program.kind !== 'berkios-concurrency-program') {
    throw new TypeError('Programme BERKIOS invalide : formatVersion 1 et kind "berkios-concurrency-program" requis.');
  }
  if (!Array.isArray(program.steps) || program.steps.length > 100) throw new TypeError('steps doit être une liste de 0 à 100 étapes.');
  const variables = Object.create(null), results = [];
  for (let index = 0; index < program.steps.length; index++) {
    const step = program.steps[index];
    if (!step || typeof step !== 'object' || Array.isArray(step)) throw new TypeError(`Étape ${index + 1} invalide.`);
    if (typeof step.id !== 'string' || !ID_RE.test(step.id)) throw new TypeError(`Identifiant invalide à l’étape ${index + 1}.`);
    if (Object.hasOwn(variables, step.id)) throw new TypeError(`Identifiant d’étape dupliqué : ${step.id}`);
    if (!CONCURRENCY_COMMANDS.includes(step.command)) throw new TypeError(`Commande de concurrence non autorisée : ${String(step.command)}`);
    if (!Array.isArray(step.args) || step.args.length > 8) throw new TypeError(`args doit être une liste de 0 à 8 éléments à l’étape ${step.id}.`);
    const args = resolveValue(step.args, variables);
    const value = await executeSystemCommand(step.command, args, options);
    variables[step.id] = value;
    if (step.saveAs !== undefined) {
      if (typeof step.saveAs !== 'string' || !ID_RE.test(step.saveAs)) throw new TypeError(`saveAs invalide à l’étape ${step.id}.`);
      if (Object.hasOwn(variables, step.saveAs)) throw new TypeError(`Nom de variable déjà utilisé : ${step.saveAs}`);
      variables[step.saveAs] = value;
    }
    results.push({ id: step.id, command: step.command, result: value });
  }
  return { name: typeof program.name === 'string' ? program.name.slice(0, 100) : 'programme-concurrence', results, variables };
}
