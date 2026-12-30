/**
 * Revue et activation des événements / procédures importés (logique de l'écran « Événements et macros » du Studio).
 * Pure et testable : aucune interface ici. Rien n'est exécuté ; activer un événement ne fait que changer son statut après
 * les contrôles de `event-runtime.mjs` (liste blanche d'actions) et, pour un événement de composant, une liaison résolue.
 */
import { validateAction, enableExcelEvent, enableExcelProcedure } from './event-runtime.mjs';
import { bindExcelEventToComponent, collectInterfaceComponents, describeExcelEventLinks } from './component-event-bridge.mjs';
import { previewEventCode } from './events-to-berkios-code.mjs';

const UI = new Set(['ui.click', 'ui.change']);
const TRIGGER_LABEL = {
  'application.start': 'À l’ouverture du classeur', 'application.beforeClose': 'Avant la fermeture', 'sheet.change': 'Modification d’une feuille',
  'sheet.selectionChange': 'Changement de sélection', 'sheet.doubleClick': 'Double-clic sur une feuille', 'sheet.activate': 'Activation d’une feuille',
  'ui.click': 'Clic sur un composant', 'ui.change': 'Changement d’un composant',
};

/** Phrase lisible pour une action (revue par l'utilisateur avant activation). */
export function describeAction(action) {
  const type = typeof action === 'string' ? action : action?.type;
  const refusal = validateAction(action);
  if (refusal) return `⚠ ${String(type)} — ${refusal}`;
  switch (type) {
    case 'excel-write': return `Écrire « ${action.value ?? ''} » dans ${action.sheet}!${action.cell}`;
    case 'excel-read': return `Lire ${action.sheet}!${action.cell}`;
    case 'excel-recalculate': return 'Recalculer le classeur';
    case 'excel-save': return 'Enregistrer le classeur';
    case 'ui-message': return `Afficher le message « ${action.message} »`;
    case 'ui-set-property': return `Définir ${action.componentName ?? action.componentId}.${action.property} = ${String(action.value)}`;
    case 'run-procedure': return `Appeler la procédure ${action.name}`;
    default: return String(type);
  }
}

/** Tableau de revue : une ligne par événement et par procédure. */
export function buildEventReview(project, source = project) {
  const links = new Map(describeExcelEventLinks(project).map(link => [link.id, link]));
  const code = new Map(previewEventCode(project, source).map(item => [item.eventId, item]));
  const widgets = collectInterfaceComponents(source);
  const interfaces = Array.isArray(source?.interfaces) ? source.interfaces : [];
  const labelOf = widget => `${interfaces.find(i => (i.widgets || []).includes(widget))?.name ?? ''} › ${widget.name || widget.id}`.replace(/^ › /, '');
  const events = (Array.isArray(project?.events) ? project.events : []).map(event => {
    const link = links.get(event.id ?? null) ?? {};
    const preview = code.get(event.id ?? null);
    const needsComponent = UI.has(event.trigger);
    const componentOk = !needsComponent || link.component === 'resolved';
    const actions = Array.isArray(event.actions) ? event.actions : [];
    return {
      id: event.id ?? null, name: event.name ?? event.id ?? event.trigger, trigger: event.trigger, triggerLabel: TRIGGER_LABEL[event.trigger] ?? event.trigger,
      status: event.status ?? 'needs_review', sourceFile: event.sourceFile ?? null, sourceLine: event.sourceLine ?? null,
      componentName: event.componentName ?? null, componentId: event.componentId ?? null,
      componentStatus: needsComponent ? (event.componentBinding?.status ?? 'unlinked') : 'not-applicable',
      needsComponent, componentOptions: needsComponent ? widgets.map(w => ({ id: w.id, label: labelOf(w) })) : [],
      actions: actions.map(describeAction), invalidActions: link.invalidActions ?? 0,
      diagnostics: [...(event.diagnostics || []).map(d => (typeof d === 'string' ? d : d.message)), ...(preview?.diagnostics || []).filter(d => d.severity !== 'info').map(d => d.message)].filter(Boolean),
      note: event.note ?? '',
      canEnable: actions.length > 0 && (link.invalidActions ?? 0) === 0 && componentOk && event.status !== 'enabled',
      blockedReason: !actions.length ? 'Aucune action sûre : complétez l’événement avant de l’activer.' : (link.invalidActions ?? 0) ? 'Une action est invalide ou non autorisée.' : !componentOk ? 'Associez d’abord l’événement à un composant.' : '',
      exportable: preview?.executable ?? false,
      code: preview?.code ?? '',
    };
  });
  const procedures = (Array.isArray(project?.procedures) ? project.procedures : []).map(procedure => {
    const actions = Array.isArray(procedure.actions) ? procedure.actions : [];
    const invalid = actions.filter(a => validateAction(a)).length;
    return {
      name: procedure.name, status: procedure.status ?? 'needs_review', sourceFile: procedure.sourceFile ?? null, sourceLine: procedure.sourceLine ?? null,
      actions: actions.map(describeAction), invalidActions: invalid,
      diagnostics: (procedure.diagnostics || []).map(d => (typeof d === 'string' ? d : d.message)).filter(Boolean),
      canEnable: actions.length > 0 && invalid === 0 && procedure.status !== 'enabled',
      blockedReason: !actions.length ? 'Aucune action sûre à exécuter.' : invalid ? 'Une action est invalide ou non autorisée.' : '',
    };
  });
  const count = (list, status) => list.filter(item => item.status === status).length;
  return { events, procedures, summary: { events: events.length, enabled: count(events, 'enabled'), needsReview: events.length - count(events, 'enabled') - count(events, 'disabled'), disabled: count(events, 'disabled'), procedures: procedures.length, proceduresEnabled: count(procedures, 'enabled') } };
}

/** Active ou désactive un événement. Lève une erreur claire si l'activation est refusée. */
export function setExcelEventState(project, eventId, state) {
  const event = (project?.events || []).find(item => item.id === eventId);
  if (!event) throw new Error(`Événement introuvable : ${String(eventId)}`);
  if (state === 'disabled') { event.status = 'disabled'; return { id: event.id, status: event.status }; }
  if (state !== 'enabled') throw new Error(`État inconnu : ${String(state)}`);
  if (UI.has(event.trigger) && event.componentBinding?.status !== 'resolved') throw new Error('Associez d’abord cet événement à un composant avant de l’activer.');
  return enableExcelEvent(project, eventId);
}

export function setExcelProcedureState(project, name, state) {
  const procedure = (project?.procedures || []).find(item => String(item?.name).toLowerCase() === String(name).toLowerCase());
  if (!procedure) throw new Error(`Procédure introuvable : ${String(name)}`);
  if (state === 'disabled') { procedure.status = 'disabled'; return { name: procedure.name, status: procedure.status }; }
  if (state !== 'enabled') throw new Error(`État inconnu : ${String(state)}`);
  return enableExcelProcedure(project, name);
}

/** Association manuelle événement -> composant (cas non résolu ou ambigu). Un événement déjà activé repasse à valider : la cible change. */
export function associateExcelEvent(project, eventId, componentId, source = project) {
  const binding = bindExcelEventToComponent(project, eventId, componentId, source);
  const event = project.events.find(item => item.id === eventId);
  if (event.status === 'enabled') event.status = 'needs_review';
  return binding;
}
