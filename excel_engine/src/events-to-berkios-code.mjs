/**
 * Traducteur « événements Excel importés -> code BERKIOS CODE » (français).
 *
 * Les événements importés (`project.events`) sont des actions DÉCLARATIVES (liste blanche de `event-runtime.mjs`) :
 * ce module ne traduit donc jamais de VBA, il convertit ces actions en commandes du langage de script des composants,
 * que le Studio (aperçu) ET l'application Flutter exportée (`berkios_script.dart`) savent exécuter. Aucun code n'est exécuté ici.
 *
 * Correspondance (uniquement des commandes déjà présentes dans les deux runtimes) :
 *   ui-message                  -> message "texte"
 *   ui-set-property text/caption/value -> set "Composant" "valeur"
 *   ui-set-property visible     -> show / hide "Composant"
 *   ui-set-property enabled     -> activer / desactiver "Composant"
 *   excel-write                 -> stocker "excel:Feuille!A1" "valeur"   (cellule = clé mémorisée ; voir limites)
 *   run-procedure               -> actions de la procédure, développées en ligne (procédure activée uniquement)
 *   excel-read / -recalculate / -save -> commentaire (sans effet hors Excel), avec diagnostic d'information
 *
 * Déclencheurs : ui.click -> « quand clic », ui.change -> « quand changement » (sur le composant lié),
 * application.start -> « quand chargement » de l'interface principale. Les déclencheurs `sheet.*` ne sont pas traduits.
 *
 * Sécurité : seuls les événements au statut `enabled` produisent du code appliqué (`applyEventScripts`) ; un événement
 * « à valider » peut être prévisualisé (`previewEventCode`) mais n'est jamais appliqué.
 */
import { validateAction } from './event-runtime.mjs';

export const GENERATED_BEGIN = '# >>> BERKIOS:EVENEMENTS-EXCEL (généré depuis les événements importés — ne pas modifier entre les repères)';
export const GENERATED_END = '# <<< BERKIOS:EVENEMENTS-EXCEL';
const SCRIPT_HEADER = '# BERKIOS CODE — script du composant';
const MAX_PROCEDURE_DEPTH = 8;
const UI_HANDLER = new Map([['ui.click', 'clic'], ['ui.change', 'changement']]);

/** Texte entre guillemets, avec les échappements du tokenizer de script (Studio et Dart). */
export function quoteScriptText(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
}

/** Clé mémorisée qui représente une cellule : `excel:Feuille!A1`. Le Studio y relie le classeur importé. */
export const cellStoreKey = (sheet, cell) => `excel:${sheet}!${String(cell).toUpperCase()}`;
const CELL_STORE_KEY = /^excel:([^!]+)!([A-Z]{1,3}[1-9]\d{0,6})$/;
/** Lecture inverse : `excel:Feuille!A1` -> { sheet, cell }, ou null. */
export function parseCellStoreKey(key) {
  const match = CELL_STORE_KEY.exec(String(key ?? ''));
  return match ? { sheet: match[1], cell: match[2] } : null;
}

function listInterfaces(source) {
  if (Array.isArray(source)) return source;
  if (Array.isArray(source?.interfaces) && source.interfaces.length) return source.interfaces;
  return source && Array.isArray(source.widgets) ? [{ id: source.activeInterfaceId ?? source.mainInterfaceId ?? 'main', name: source.name, widgets: source.widgets }] : [];
}
const allWidgets = source => listInterfaces(source).flatMap(iface => iface.widgets || []);

function findTarget(action, widgets) {
  return widgets.find(w => (action.componentId && w.id === action.componentId) || (action.componentName && (w.name === action.componentName || w.id?.endsWith(`__${action.componentName}`))));
}

const scalarText = value => (value === null || value === undefined ? '' : typeof value === 'boolean' ? String(value) : String(value));

/**
 * Traduit une liste d'actions en lignes de script (sans indentation).
 * `ctx` : { project, widgets, depth, seen }. Les actions invalides ou non traduisibles sont signalées, jamais devinées.
 */
function translateActions(actions, ctx, origin) {
  const lines = [];
  const diagnostics = [];
  for (const action of Array.isArray(actions) ? actions : []) {
    const refusal = validateAction(action);
    const type = typeof action === 'string' ? action : action?.type;
    if (refusal) { diagnostics.push({ severity: 'error', code: 'EVENT_CODE_INVALID_ACTION', origin, message: `Action ${String(type)} ignorée : ${refusal}` }); continue; }
    switch (type) {
      case 'ui-message':
        lines.push(`message ${quoteScriptText(action.message)}`);
        break;
      case 'excel-write':
        lines.push(`stocker ${quoteScriptText(cellStoreKey(action.sheet, action.cell))} ${quoteScriptText(scalarText(action.value))}`);
        break;
      case 'ui-set-property': {
        const target = findTarget(action, ctx.widgets);
        if (!target) { diagnostics.push({ severity: 'error', code: 'EVENT_CODE_TARGET_MISSING', origin, message: `Composant cible introuvable : ${action.componentName ?? action.componentId ?? '?'}.` }); break; }
        const property = String(action.property || '').toLowerCase();
        const ref = quoteScriptText(target.name || target.id);
        if (property === 'visible') lines.push(`${action.value ? 'show' : 'hide'} ${ref}`);
        else if (property === 'enabled') lines.push(`${action.value ? 'activer' : 'desactiver'} ${ref}`);
        else if (['text', 'caption', 'value'].includes(property)) lines.push(`set ${ref} ${quoteScriptText(scalarText(action.value))}`);
        else diagnostics.push({ severity: 'error', code: 'EVENT_CODE_PROPERTY', origin, message: `Propriété non traduite : ${property}.` });
        break;
      }
      case 'run-procedure': {
        const procedure = (Array.isArray(ctx.project?.procedures) ? ctx.project.procedures : []).find(p => String(p?.name).toLowerCase() === String(action.name).toLowerCase());
        const key = String(action.name).toLowerCase();
        if (!procedure) { diagnostics.push({ severity: 'error', code: 'EVENT_CODE_PROCEDURE_MISSING', origin, message: `Procédure introuvable : ${action.name}.` }); break; }
        if (procedure.status !== 'enabled') { diagnostics.push({ severity: 'warning', code: 'EVENT_CODE_PROCEDURE_NOT_ENABLED', origin, message: `Procédure ${procedure.name} non activée : appel non traduit.` }); lines.push(`# procédure ${procedure.name} non activée — appel non traduit`); break; }
        if (ctx.depth >= MAX_PROCEDURE_DEPTH || ctx.seen.has(key)) { diagnostics.push({ severity: 'error', code: 'EVENT_CODE_PROCEDURE_RECURSION', origin, message: `Appel récursif ou trop profond : ${procedure.name}.` }); break; }
        lines.push(`# procédure ${procedure.name}`);
        const nested = translateActions(procedure.actions, { ...ctx, depth: ctx.depth + 1, seen: new Set([...ctx.seen, key]) }, origin);
        lines.push(...nested.lines); diagnostics.push(...nested.diagnostics);
        break;
      }
      case 'excel-read': case 'excel-recalculate': case 'excel-save':
        lines.push(`# ${type} : sans effet dans l'application autonome`);
        diagnostics.push({ severity: 'info', code: 'EVENT_CODE_NO_EFFECT', origin, message: `${type} n'a pas d'équivalent hors Excel : ignoré.` });
        break;
      default:
        diagnostics.push({ severity: 'error', code: 'EVENT_CODE_UNSUPPORTED_ACTION', origin, message: `Action non traduite : ${String(type)}.` });
    }
  }
  return { lines, diagnostics };
}

/**
 * Traduit UN événement. Retourne { handler, scope, lines, diagnostics, executable, componentId? }.
 *  - scope « component » (clic/changement) ou « interface » (chargement) ;
 *  - executable = false si le déclencheur n'est pas traduisible, si le composant n'est pas résolu, ou si une action est en erreur.
 */
export function translateEventToCode(event, project, source = project) {
  const origin = event?.id ?? event?.name ?? null;
  const widgets = allWidgets(source);
  const result = { eventId: event?.id ?? null, name: event?.name ?? null, status: event?.status ?? null, scope: null, handler: null, lines: [], diagnostics: [], executable: false };
  const fail = (code, message) => { result.diagnostics.push({ severity: 'error', code, origin, message }); return result; };

  if (event?.trigger === 'application.start') { result.scope = 'interface'; result.handler = 'chargement'; }
  else if (UI_HANDLER.has(event?.trigger)) {
    result.scope = 'component'; result.handler = UI_HANDLER.get(event.trigger);
    const widget = event.componentId ? widgets.find(w => w.id === event.componentId) : null;
    if (!widget) return fail('EVENT_CODE_COMPONENT_UNRESOLVED', `${event.name || event.trigger} : composant non résolu — associez l'événement à un composant avant de le traduire.`);
    result.componentId = widget.id;
    result.interfaceId = listInterfaces(source).find(i => (i.widgets || []).includes(widget))?.id ?? null;
  } else return fail('EVENT_CODE_TRIGGER_UNSUPPORTED', `Déclencheur non traduit en code d'application : ${String(event?.trigger)}.`);

  if (!Array.isArray(event.actions) || !event.actions.length) return fail('EVENT_CODE_NO_ACTION', `${event.name || event.trigger} : aucune action sûre à traduire.`);
  const translated = translateActions(event.actions, { project, widgets, depth: 0, seen: new Set() }, origin);
  result.lines = [`# Événement Excel : ${event.name || event.id || event.trigger}`, ...translated.lines];
  result.diagnostics.push(...translated.diagnostics);
  result.executable = !translated.diagnostics.some(d => d.severity === 'error');
  return result;
}

function handlerBlock(handlers) {
  const out = [];
  for (const [handler, lines] of handlers) { out.push(`quand ${handler}`); out.push(...lines.map(line => `  ${line}`)); }
  return out.join('\n');
}

/**
 * Code généré pour tout le projet : regroupe par composant (ou interface) et par gestionnaire.
 * `options.includeUnvalidated` : inclut aussi les événements non activés (prévisualisation uniquement).
 */
export function generateEventScripts(project, source = project, options = {}) {
  const translations = (Array.isArray(project?.events) ? project.events : []).map(event => translateEventToCode(event, project, source));
  const diagnostics = translations.flatMap(t => t.diagnostics);
  const skipped = [];
  const components = new Map();
  const interfaces = new Map();
  const mainId = project?.mainInterfaceId ?? listInterfaces(source).find(i => i.kind === 'page')?.id ?? listInterfaces(source)[0]?.id ?? null;
  for (const t of translations) {
    if (!t.executable) { skipped.push({ eventId: t.eventId, reason: 'non traduisible', diagnostics: t.diagnostics.length }); continue; }
    if (t.status !== 'enabled' && !options.includeUnvalidated) { skipped.push({ eventId: t.eventId, reason: 'non activé' }); continue; }
    const bucket = t.scope === 'component' ? components : interfaces;
    const key = t.scope === 'component' ? t.componentId : mainId;
    if (!key) { skipped.push({ eventId: t.eventId, reason: 'aucune interface principale' }); continue; }
    if (!bucket.has(key)) bucket.set(key, { handlers: new Map(), events: [] });
    const entry = bucket.get(key);
    entry.handlers.set(t.handler, [...(entry.handlers.get(t.handler) ?? []), ...t.lines]);
    entry.events.push(t.eventId);
  }
  const finish = map => [...map.entries()].map(([id, e]) => ({ id, events: e.events, block: `${GENERATED_BEGIN}\n${handlerBlock(e.handlers)}\n${GENERATED_END}` }));
  return { translations, components: finish(components), interfaces: finish(interfaces), skipped, diagnostics };
}

/** Texte de revue pour l'utilisateur : le code BERKIOS qui serait produit pour chaque événement (même non activé). */
export function previewEventCode(project, source = project) {
  return (Array.isArray(project?.events) ? project.events : []).map(event => {
    const t = translateEventToCode(event, project, source);
    return {
      eventId: t.eventId, name: t.name, status: t.status, executable: t.executable, scope: t.scope, handler: t.handler,
      code: t.handler && t.lines.length ? `quand ${t.handler}\n${t.lines.map(l => `  ${l}`).join('\n')}` : '',
      diagnostics: t.diagnostics,
    };
  });
}

const BLOCK_RE = new RegExp(`${escapeRegExp(GENERATED_BEGIN)}[\\s\\S]*?${escapeRegExp(GENERATED_END)}\\n?`);
function escapeRegExp(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** Insère, remplace ou retire le bloc généré dans un script existant, en conservant le code de l'utilisateur. */
export function mergeGeneratedBlock(existingSource, block) {
  const current = typeof existingSource === 'string' ? existingSource : '';
  const base = current.replace(BLOCK_RE, '').replace(/\s+$/, '');
  if (!block) return base.replace(SCRIPT_HEADER, '').trim() ? `${base}\n` : '';
  const head = base || SCRIPT_HEADER;
  return `${head}\n${block}\n`;
}

/**
 * Applique le code généré dans `widget.script` / `interface.script` de `source` (À APPELER SUR UNE COPIE du projet, p. ex. à l'export :
 * dans le Studio, les événements restent exécutés par le moteur déclaratif ; les scripts générés serviraient en double).
 * Idempotent. Le code de l'utilisateur hors repères n'est jamais modifié. Un événement non activé retire son code.
 */
export function applyEventScripts(project, source = project) {
  const generated = generateEventScripts(project, source);
  const byComponent = new Map(generated.components.map(c => [c.id, c.block]));
  const byInterface = new Map(generated.interfaces.map(c => [c.id, c.block]));
  let applied = 0, removed = 0;
  const touch = (holder, block) => {
    const before = holder.script?.source ?? '';
    const hadBlock = BLOCK_RE.test(before);
    const next = mergeGeneratedBlock(before, block);
    if (next === before) return;
    if (next) holder.script = { language: holder.script?.language ?? 'fr', ...(holder.script?.target ? { target: holder.script.target } : {}), source: next };
    else delete holder.script;
    if (block) applied++; else if (hadBlock) removed++;
  };
  for (const iface of listInterfaces(source)) {
    touch(iface, byInterface.get(iface.id) ?? null);
    for (const widget of iface.widgets || []) touch(widget, byComponent.get(widget.id) ?? null);
  }
  return { applied, removed, events: generated.components.flatMap(c => c.events).concat(generated.interfaces.flatMap(i => i.events)).length, skipped: generated.skipped, diagnostics: generated.diagnostics };
}

/**
 * Copie du projet destinée à l'export (génération Flutter/Dart, paquet) avec le code des événements activés intégré.
 * Le projet de travail n'est jamais modifié. L'interface active est resynchronisée sur `project.widgets` avant la copie,
 * puis `widgets` est relié à nouveau à l'interface active : sinon la sérialisation écraserait les scripts ajoutés.
 */
export function projectWithEventCode(project) {
  const synced = { ...project, interfaces: (project.interfaces || []).map(iface => (iface.id === project.activeInterfaceId ? { ...iface, canvas: project.canvas, widgets: project.widgets } : iface)) };
  const copy = JSON.parse(JSON.stringify(synced));
  const active = (copy.interfaces || []).find(iface => iface.id === copy.activeInterfaceId);
  if (active) { copy.widgets = active.widgets; copy.canvas = active.canvas; }
  const report = applyEventScripts(copy, copy);
  return { project: copy, report };
}
