/**
 * Pont événements Excel <-> composants BERKIOS.
 *
 * Deux mondes coexistaient sans lien : les événements importés d'Excel/VBA (`project.events`, qui désignent un
 * contrôle par son NOM : `componentName` / `formName`) et les composants BERKIOS du Studio (`widget.id`,
 * `interface.id`). Ce module :
 *   1. résout chaque événement d'interface vers le composant réel (`linkExcelEventsToComponents`) ;
 *   2. transforme une interaction sur un composant (clic, changement) en déclencheur du runtime d'événements
 *      (`handleComponentEvent`) et renvoie ce qui a changé dans l'interface ;
 *   3. relit la liaison cellule des deux formes existantes (`resolveCellBinding`).
 * Aucun code VBA/JavaScript n'est exécuté : tout passe par `dispatchExcelEvent` et sa liste blanche d'actions.
 * La résolution n'active jamais un événement : le statut `needs_review` reste à valider explicitement.
 */
import { dispatchExcelEvent, validateAction } from './event-runtime.mjs';
import { updateExcelComponent } from './components-runtime.mjs';
import { refreshExcelBindings, normalizeBinding } from './studio-bindings.mjs';

const UI_TRIGGERS = new Set(['ui.click', 'ui.change']);
/** Interaction Studio -> déclencheur du runtime. Tout le reste est ignoré, jamais deviné. */
const STUDIO_EVENT_TRIGGER = new Map([['click', 'ui.click'], ['change', 'ui.change'], ['input', 'ui.change']]);

/** Même normalisation que le générateur d'interfaces (CamelCase -> snake_case, sans accents). */
export function normalizeComponentName(value) {
  const snake = String(value ?? '').replace(/([a-z0-9])([A-Z])/g, '$1_$2');
  return snake.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
}

function listInterfaces(source) {
  if (Array.isArray(source)) return source;
  if (Array.isArray(source?.interfaces) && source.interfaces.length) return source.interfaces;
  return source && Array.isArray(source.widgets) ? [{ id: source.activeInterfaceId ?? source.mainInterfaceId ?? 'main', name: source.name, widgets: source.widgets }] : [];
}

/** Liste plate des composants (mêmes références que dans les interfaces : les effets du runtime s'y appliquent). */
export function collectInterfaceComponents(source) {
  const components = [];
  for (const iface of listInterfaces(source)) for (const widget of iface.widgets || []) components.push(widget);
  return components;
}

function ownerInterface(source, widget) {
  return listInterfaces(source).find(iface => (iface.widgets || []).includes(widget)) ?? null;
}

function formMatches(iface, formName) {
  const wanted = normalizeComponentName(formName);
  if (!wanted) return true;
  return [iface.sourceForm, iface.name, String(iface.id ?? '').replace(/^if_/, '')].some(candidate => candidate && normalizeComponentName(candidate) === wanted);
}

/**
 * Résout chaque événement UI (`ui.click` / `ui.change`) vers un composant réel et l'enregistre dans
 * `event.componentBinding` + `event.componentId`. Cas ambigu ou introuvable : diagnostic, rien n'est deviné.
 * Idempotent. Ne modifie jamais `event.status`.
 */
export function linkExcelEventsToComponents(project, source = project) {
  const interfaces = listInterfaces(source);
  const diagnostics = [];
  const summary = { resolved: 0, unresolved: 0, ambiguous: 0, skipped: 0 };
  for (const event of Array.isArray(project?.events) ? project.events : []) {
    if (!UI_TRIGGERS.has(event.trigger) || !event.componentName) { summary.skipped++; continue; }
    const wanted = normalizeComponentName(event.componentName);
    const candidates = [];
    for (const iface of interfaces) {
      if (event.formName && !formMatches(iface, event.formName)) continue;
      for (const widget of iface.widgets || []) {
        if (normalizeComponentName(widget.name) === wanted) candidates.push({ iface, widget });
      }
    }
    const where = event.formName ? ` du formulaire « ${event.formName} »` : '';
    if (candidates.length === 1) {
      const { iface, widget } = candidates[0];
      event.componentId = widget.id;
      event.componentBinding = { status: 'resolved', interfaceId: iface.id ?? null, componentId: widget.id, componentName: widget.name };
      summary.resolved++;
    } else if (candidates.length === 0) {
      delete event.componentId;
      event.componentBinding = { status: 'unresolved' };
      diagnostics.push({ code: 'EXCEL_EVENT_COMPONENT_UNRESOLVED', eventId: event.id ?? null, message: `${event.name || event.trigger} : aucun composant « ${event.componentName} »${where}. Associer l'événement manuellement avant activation.` });
      summary.unresolved++;
    } else {
      delete event.componentId;
      event.componentBinding = { status: 'ambiguous', candidates: candidates.map(c => c.widget.id) };
      diagnostics.push({ code: 'EXCEL_EVENT_COMPONENT_AMBIGUOUS', eventId: event.id ?? null, message: `${event.name || event.trigger} : ${candidates.length} composants « ${event.componentName} »${where} (${candidates.map(c => c.widget.id).join(', ')}). Choisir le composant avant activation.` });
      summary.ambiguous++;
    }
  }
  return { ...summary, diagnostics };
}

/**
 * Association manuelle d'un événement à un composant précis (cas non résolu ou ambigu). Refuse un composant absent.
 * Ne change pas le statut : l'événement reste à valider.
 */
export function bindExcelEventToComponent(project, eventId, componentId, source = project) {
  const event = (project?.events || []).find(item => item.id === eventId);
  if (!event) throw new Error(`Événement introuvable : ${String(eventId)}`);
  if (!UI_TRIGGERS.has(event.trigger)) throw new Error(`Seuls les événements UI peuvent être associés à un composant (déclencheur : ${String(event.trigger)}).`);
  const widget = collectInterfaceComponents(source).find(item => item.id === componentId);
  if (!widget) throw new Error(`Composant introuvable : ${String(componentId)}`);
  const iface = ownerInterface(source, widget);
  event.componentId = widget.id;
  event.componentBinding = { status: 'resolved', interfaceId: iface?.id ?? null, componentId: widget.id, componentName: widget.name, manual: true };
  return event.componentBinding;
}

/** Liaison cellule d'un composant (forme moteur ou Studio), ou null. Voir `normalizeBinding`. */
export const resolveCellBinding = (component, project = null) => normalizeBinding(component?.excelBinding, project);

const trackedState = widget => ({ text: widget.text, visible: widget.visible, disabled: widget.disabled, props: JSON.parse(JSON.stringify(widget.props ?? {})) });

function diffWidget(id, before, after) {
  const changes = [];
  for (const key of ['text', 'visible', 'disabled']) if (before[key] !== after[key]) changes.push({ componentId: id, property: key, from: before[key] ?? null, to: after[key] ?? null });
  for (const key of new Set([...Object.keys(before.props), ...Object.keys(after.props)])) {
    if (JSON.stringify(before.props[key]) !== JSON.stringify(after.props[key])) changes.push({ componentId: id, property: `props.${key}`, from: before.props[key] ?? null, to: after.props[key] ?? null });
  }
  return changes;
}

function collectMessages(dispatches) {
  const messages = [];
  const walk = actions => { for (const r of actions || []) { if (r.type === 'ui-message' && r.status === 'ok') messages.push(r.result.message); if (r.type === 'run-procedure') walk(r.result?.actions); } };
  for (const dispatch of dispatches) for (const r of dispatch.results || []) walk(r.actions);
  return messages;
}

/**
 * Point d'entrée Studio : un composant a reçu une interaction.
 * `interaction` : { componentId, event: 'click'|'change'|'input', value? }
 *  - `click`  -> `ui.click` ;
 *  - `change`/`input` -> écrit `value` dans la cellule liée (si la liaison est modifiable, validation de saisie incluse),
 *    recalcule, puis déclenche `sheet.change` et `ui.change`.
 * Retourne `changes` (propriétés de composants modifiées) et `messages` (`ui-message`) à rendre par l'interface.
 * Les événements non activés ne s'exécutent pas : ils sont signalés dans `pending`.
 */
export function handleComponentEvent(project, source, interaction, options = {}) {
  const trigger = STUDIO_EVENT_TRIGGER.get(String(interaction?.event ?? '').toLowerCase());
  if (!trigger) return { status: 'ignored', reason: `Interaction non prise en charge : ${String(interaction?.event)}`, changes: [], messages: [], dispatches: [], pending: [] };
  const components = collectInterfaceComponents(source);
  const widget = components.find(item => item.id === interaction.componentId);
  if (!widget) throw new Error(`Composant introuvable : ${String(interaction.componentId)}`);
  const iface = ownerInterface(source, widget);
  const formName = iface?.sourceForm ?? iface?.name ?? undefined;
  refreshExcelBindings(project, components); // synchronisation préalable : `changes` ne contient que les effets de l'événement
  const before = new Map(components.map(c => [c.id, trackedState(c)]));
  const payloadBase = { componentId: widget.id, componentName: widget.name, ...(formName ? { formName } : {}) };
  const dispatchOptions = { components, recalculateAfterEvent: options.recalculateAfterEvent !== false };
  const dispatches = [];
  let write = null;

  if (trigger === 'ui.change') {
    const binding = resolveCellBinding(widget, project);
    if (binding && 'value' in interaction) {
      const runtimeComponent = { ...widget, excelBinding: binding };
      const outcome = updateExcelComponent(project, runtimeComponent, interaction.value, { components, eventPayload: payloadBase });
      if (outcome.status === 'invalid') return { status: 'invalid', validation: outcome.validation, changes: [], messages: [], dispatches: [], pending: [] };
      widget.props = { ...(widget.props || {}), [binding.property]: outcome.value };
      write = { sheet: binding.sheet, cell: binding.cell, previous: outcome.previous, value: outcome.value };
      dispatches.push(...outcome.events);
    } else {
      dispatches.push(dispatchExcelEvent(project, 'ui.change', { ...payloadBase, ...(interaction.value !== undefined ? { value: interaction.value } : {}) }, dispatchOptions));
    }
  } else {
    dispatches.push(dispatchExcelEvent(project, 'ui.click', payloadBase, dispatchOptions));
  }
  refreshExcelBindings(project, components);

  const changes = [];
  for (const c of components) changes.push(...diffWidget(c.id, before.get(c.id), trackedState(c)));
  const pending = dispatches.flatMap(d => d.results).filter(r => r.status === 'needs_review').map(r => r.eventId);
  return { status: 'ok', trigger, write, changes, messages: collectMessages(dispatches), dispatches, pending };
}

/**
 * Tableau de revue pour l'utilisateur : par événement, cible résolue, actions valides, activable ou non.
 */
export function describeExcelEventLinks(project) {
  return (Array.isArray(project?.events) ? project.events : []).map(event => {
    const invalid = (event.actions || []).map(a => validateAction(a)).filter(Boolean);
    const needsComponent = UI_TRIGGERS.has(event.trigger) && Boolean(event.componentName);
    const component = needsComponent ? (event.componentBinding?.status ?? 'unlinked') : 'not-applicable';
    return {
      id: event.id ?? null, name: event.name ?? null, trigger: event.trigger, status: event.status,
      component, componentId: event.componentId ?? null,
      actions: (event.actions || []).length, invalidActions: invalid.length,
      activatable: (event.actions || []).length > 0 && invalid.length === 0 && (!needsComponent || component === 'resolved'),
    };
  });
}
