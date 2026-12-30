/** Runtime déclaratif Excel -> BERKIOS. Aucun code VBA/JavaScript n'est évalué. */
import { executeExcelAction, refreshExcelBindings } from './studio-bindings.mjs';

const ALLOWED_TRIGGERS = new Set([
  'application.start', 'application.beforeClose', 'sheet.change',
  'sheet.selectionChange', 'sheet.doubleClick', 'sheet.activate', 'ui.click', 'ui.change'
]);
const ALLOWED_ACTIONS = new Set(['excel-read', 'excel-write', 'excel-recalculate', 'excel-save', 'ui-set-property', 'ui-message', 'run-procedure']);
const MAX_PROCEDURE_DEPTH = 8;
const MAX_ACTIONS_PER_DISPATCH = 1000;
const CELL_ADDRESS = /^[A-Za-z]{1,3}[1-9]\d{0,6}$/;
const isLiteral = v => v === null || ['string', 'number', 'boolean'].includes(typeof v);

/**
 * Valide la forme d'une action AVANT exécution : seuls des champs attendus, des valeurs littérales
 * et des adresses de cellule valides passent. Retourne un message de refus, ou null si l'action est valide.
 */
export function validateAction(action) {
  const type = typeof action === 'string' ? action : action?.type;
  if (!ALLOWED_ACTIONS.has(type)) return 'Action non autorisée.';
  if (typeof action === 'string') return ['excel-recalculate', 'excel-save'].includes(type) ? null : 'Paramètres manquants.';
  if (type === 'excel-read' || type === 'excel-write') {
    if (typeof action.sheet !== 'string' || !action.sheet || typeof action.cell !== 'string' || !CELL_ADDRESS.test(action.cell)) return 'Feuille ou cellule invalide.';
    if (type === 'excel-write' && !isLiteral(action.value)) return 'Seules les valeurs littérales sont autorisées.';
  }
  if (type === 'ui-message' && (typeof action.message !== 'string' || action.message.length > 2000)) return 'Message invalide.';
  if (type === 'run-procedure' && (typeof action.name !== 'string' || !/^[A-Za-z_]\w*$/.test(action.name))) return 'Nom de procédure invalide.';
  if (type === 'ui-set-property' && !isLiteral(action.value)) return 'Seules les valeurs littérales sont autorisées.';
  return null;
}

function eventMatches(event, trigger, payload = {}) {
  if (!event || event.trigger !== trigger || event.status === 'disabled') return false;
  if (event.sheet && payload.sheet && event.sheet !== payload.sheet) return false;
  if (event.componentId && payload.componentId && event.componentId !== payload.componentId) return false;
  if (event.componentName && payload.componentName && event.componentName !== payload.componentName) return false;
  if (event.formName && payload.formName && event.formName.toLowerCase() !== String(payload.formName).toLowerCase()) return false;
  return true;
}

/**
 * Exécute UNE action autorisée. Tout passe par le runtime BERKIOS : le code VBA d'origine n'est jamais évalué,
 * seules ces actions déclaratives (validées par validateAction) ont un effet. Une erreur reste isolée à l'action.
 */
function runAction(project, action, ctx, depth) {
  const type = typeof action === 'string' ? action : action?.type;
  if (ctx.budget.actions++ >= MAX_ACTIONS_PER_DISPATCH) return { status: 'rejected', type: type ?? null, reason: 'Limite d’actions par déclenchement atteinte.' };
  const refusal = validateAction(action);
  if (refusal) return { status: 'rejected', type: type ?? null, reason: refusal };
  try {
    if (type === 'ui-message') return { status: 'ok', type, result: { message: action.message } };
    if (type === 'run-procedure') {
      if (depth >= MAX_PROCEDURE_DEPTH) return { status: 'rejected', type, reason: 'Profondeur maximale d’appels de procédures atteinte.' };
      const procedure = (Array.isArray(project?.procedures) ? project.procedures : []).find(p => String(p?.name).toLowerCase() === action.name.toLowerCase());
      if (!procedure) return { status: 'rejected', type, reason: `Procédure introuvable : ${action.name}.` };
      if (procedure.status !== 'enabled') return { status: 'rejected', type, reason: `Procédure ${procedure.name} non activée après validation.` };
      const nested = (Array.isArray(procedure.actions) ? procedure.actions : []).map(item => runAction(project, item, ctx, depth + 1));
      return { status: nested.every(r => r.status === 'ok') ? 'ok' : 'partial', type, result: { procedure: procedure.name, actions: nested } };
    }
    if (type === 'ui-set-property') {
      const allowedProperties = new Set(['value', 'text', 'caption', 'visible', 'enabled']);
      const property = String(action.property || '').toLowerCase();
      const target = ctx.options.components?.find(c => c.name === action.componentName || c.id === action.componentId || c.id?.endsWith(`__${action.componentName}`));
      if (!target || !allowedProperties.has(property)) return { status: 'rejected', type, reason: 'Contrôle cible introuvable ou propriété non autorisée.' };
      if (property === 'text' || property === 'caption') target.text = action.value;
      else if (property === 'visible') target.visible = Boolean(action.value);
      else if (property === 'enabled') target.disabled = !Boolean(action.value);
      else target.props = { ...(target.props || {}), value: action.value };
      return { status: 'ok', type, result: { componentName: target.name || action.componentName, property, value: action.value } };
    }
    const component = ctx.options.components?.find(c => c.id === ctx.event?.componentId);
    return { status: 'ok', type, result: executeExcelAction(project, action, { component }) };
  } catch (error) {
    return { status: 'error', type, reason: String(error?.message || error) };
  }
}

/**
 * Événement de projet attendu : {id, trigger, status:'enabled', sheet?, componentId?, actions:[{type,...}]}.
 * Les événements issus du VBA doivent rester en needs_review jusqu'à validation explicite.
 */
export function dispatchExcelEvent(project, trigger, payload = {}, options = {}) {
  if (!ALLOWED_TRIGGERS.has(trigger)) throw new Error(`Déclencheur Excel non autorisé : ${String(trigger)}`);
  const events = Array.isArray(project?.events) ? project.events : [];
  const matches = events.filter(event => eventMatches(event, trigger, payload));
  const results = [];
  const budget = { actions: 0 };
  for (const event of matches) {
    if (event.status !== 'enabled') {
      results.push({ eventId: event.id ?? null, status: 'needs_review', reason: 'Événement non activé après validation.' });
      continue;
    }
    const ctx = { options, event, budget };
    const actionResults = (Array.isArray(event.actions) ? event.actions : []).map(action => runAction(project, action, ctx, 0));
    if (options.recalculateAfterEvent && ['sheet.change', 'ui.change', 'ui.click'].includes(trigger)) {
      actionResults.push(runAction(project, { type: 'excel-recalculate' }, ctx, 0));
    }
    if (options.components) refreshExcelBindings(project, options.components);
    results.push({ eventId: event.id ?? null, status: 'dispatched', actions: actionResults });
  }
  return { trigger, matched: matches.length, results };
}

const allActionsValid = actions => Array.isArray(actions) && actions.length > 0 && actions.every(action => validateAction(action) === null);

/** Activation explicite après validation utilisateur et vérification de la liste blanche. */
export function enableExcelEvent(project, eventId) {
  const event = (project?.events || []).find(item => item.id === eventId);
  if (!event) throw new Error(`Événement introuvable : ${String(eventId)}`);
  if (!ALLOWED_TRIGGERS.has(event.trigger)) throw new Error(`Déclencheur non pris en charge : ${String(event.trigger)}`);
  if (!allActionsValid(event.actions)) {
    throw new Error('L’événement doit contenir uniquement des actions BERKIOS autorisées et valides, et au moins une action avant activation.');
  }
  event.status = 'enabled';
  return { id: event.id, status: event.status };
}

/** Activation explicite d'une procédure appelable (bouton, autre procédure) par `run-procedure`. */
export function enableExcelProcedure(project, name) {
  const procedure = (project?.procedures || []).find(item => String(item?.name).toLowerCase() === String(name).toLowerCase());
  if (!procedure) throw new Error(`Procédure introuvable : ${String(name)}`);
  if (!allActionsValid(procedure.actions)) throw new Error('La procédure doit contenir uniquement des actions BERKIOS autorisées et valides, et au moins une action avant activation.');
  procedure.status = 'enabled';
  return { name: procedure.name, status: procedure.status };
}
