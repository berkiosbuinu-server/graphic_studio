/**
 * Liaison des macros VBA traduites aux composants et interfaces d'un projet importé (v0.7.245).
 *
 * Pour chaque module VBA du projet (`excelTranslation.macros[].source`), `bindVbaMacros` :
 *  1. traduit les procédures en fonctions BERKIOS CODE (vba-component-translator.mjs) ;
 *  2. attache à chaque bouton / image / forme de dessin la macro qui lui est affectée dans Excel (attribut `macro` du dessin) :
 *     `widget.script` = « quand clic » + appel de la fonction ;
 *  3. attache les événements : contrôle de UserForm (`Bouton_Click`), `Workbook_Open` (« quand chargement »),
 *     `UserForm_QueryClose` (« quand fermeture ») ; `Workbook_BeforeClose` est appelé par `Application.Quit` (comme dans Excel) ;
 *  4. place dans le code de chaque interface les fonctions dont ses composants ont besoin (bloc délimité, idempotent).
 * Rien n'est exécuté. Les instructions sans traduction sont conservées en commentaire et listées dans `excelTranslation.componentCode`.
 */
import { translateVbaModule, macroFunctionName } from './vba-component-translator.mjs';

export const MACROS_BEGIN = '# >>> BERKIOS:MACROS-VBA (généré depuis le VBA importé — ne pas modifier entre les repères)';
export const MACROS_END = '# <<< BERKIOS:MACROS-VBA';
const HEADER = '# BERKIOS CODE — script du composant (traduit depuis une macro VBA)';

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const stem = file => String(file).replace(/\.[^.]+$/, '');
const kindOf = (file, name) => (/\.frm$/i.test(file) ? 'form' : /\.cls$/i.test(file) ? (/^(ThisWorkbook|Feuil\d+|Sheet\d+)$/i.test(name) ? 'document' : 'class') : 'standard');

function mergeBlock(existing, block) {
  const text = String(existing || '');
  const a = text.indexOf(MACROS_BEGIN), b = text.indexOf(MACROS_END);
  if (a >= 0 && b > a) return (text.slice(0, a).trimEnd() + (block ? '\n\n' + block : '') + text.slice(b + MACROS_END.length)).trim() + '\n';
  return block ? (text.trim() ? text.trimEnd() + '\n\n' : '') + block + '\n' : text;
}
const functionText = (name, locals, lines) => {
  const body = [...locals.map(v => `  local ${v}`), ...lines.map(l => `  ${l}`)];
  if (!lines.some(l => !l.startsWith('#'))) body.push('  message.avertir "Macro non traduite : voir les commentaires # VBA non traduit." modal');
  return [`fonction ${name}`, ...body].join('\n');
};
const calls = lines => lines.flatMap(l => [...l.matchAll(/\bmacro_[a-z0-9_]+/g)].map(m => m[0]));

/** `[0]!Module4.demandermotdepasse` | `'Classeur.xlsm'!accueil` → { module?, name }. */
export function parseMacroReference(raw) {
  if (!raw) return null;
  let s = String(raw).trim().replace(/^'[^']*'!/, '').replace(/^\[\d+\]!/, '').replace(/^[^!]*!/, '');
  const dot = s.lastIndexOf('.');
  return dot >= 0 ? { module: s.slice(0, dot), name: s.slice(dot + 1) } : { name: s };
}

export function bindVbaMacros(project, options = {}) {
  const diagnostics = [];
  const macros = (project.excelTranslation?.macros || []).filter(m => typeof m.source === 'string');
  const modules = macros.map(m => ({ file: m.sourceFile || m.name, name: stem(m.sourceFile || m.name), kind: kindOf(m.sourceFile || m.name, stem(m.sourceFile || m.name)), source: m.source }));
  const interfaces = project.interfaces || [];
  const mainId = project.mainInterfaceId || project.activeInterfaceId || interfaces[0]?.id;
  // Priorité à l'inventaire OOXML des ListObjects ; repli sur excelTables pour les anciens projets.
  const inventoryTables = (project.excelPackage?.inventory?.sheets || []).flatMap(s => (s.features?.tables || []).map(t => String(t.name)));
  const legacyTables = (project.excelTables || []).map(t => String(t.name || '')).filter(Boolean);
  const tables = new Set([...inventoryTables, ...legacyTables].map(name => name.toLowerCase()));
  const procNames = new Set();
  for (const m of modules) for (const mm of m.source.matchAll(/^\s*(?:(?:Public|Private|Friend)\s+)?(?:Static\s+)?(?:Sub|Function)\s+([\p{L}_][\p{L}\p{N}_]*)/gimu)) procNames.add(mm[1].toLowerCase());
  const hasBeforeClose = modules.some(m => m.kind === 'document' && /Sub\s+Workbook_BeforeClose\b/i.test(m.source));
  const formInterface = name => interfaces.find(i => String(i.sourceForm || '').toLowerCase() === String(name).toLowerCase());

  // 1. traduction
  const translated = [];
  for (const m of modules) {
    const form = m.kind === 'form' ? formInterface(m.name) : null;
    const controls = new Map();
    for (const w of form?.widgets || []) { controls.set(String(w.name).toLowerCase(), w.name); controls.set(norm(w.name), w.name); }
    const result = translateVbaModule(m.source, {
      moduleName: m.name, kind: m.kind, tables, controls, externalProcedures: procNames,
      beforeCloseFn: hasBeforeClose ? macroFunctionName('Workbook_BeforeClose') : null,
      sheetName: name => interfaces.find(i => String(i.name).toLowerCase() === String(name).toLowerCase())?.name ?? name,
      sheetInterface: name => interfaces.find(i => i.kind !== 'modal' && !i.sourceForm && String(i.name).toLowerCase() === String(name).toLowerCase())?.id,
      formTarget: name => formInterface(name)?.id,
    });
    translated.push({ module: m, form, ...result });
    for (const d of result.diagnostics) diagnostics.push({ ...d, module: m.name });
  }
  const procs = translated.flatMap(t => t.procedures.map(p => ({ ...p, moduleName: t.module.name, form: t.form })));
  const byFn = new Map(procs.map(p => [p.fnName, p]));
  for (const p of procs) for (const d of p.diagnostics) diagnostics.push({ ...d, module: p.moduleName, procedure: p.name });

  // 2. fonctions nécessaires à une liste de points d'entrée (fermeture transitive des appels)
  const closure = roots => {
    const seen = new Set(), order = [];
    const visit = fn => {
      if (seen.has(fn)) return; seen.add(fn);
      const p = byFn.get(fn); if (!p) { return; }
      for (const l of [...p.code, ...p.helpers.flatMap(h => h.lines)]) for (const c of calls([l])) if (byFn.has(c)) visit(c);
      order.push(p);
    };
    roots.forEach(visit); return order;
  };
  const functionsSource = procedures => procedures.flatMap(p => [
    functionText(p.fnName, p.locals, p.code),
    ...p.helpers.map(h => functionText(h.fnName, [], h.lines)),
  ]).join('\n\n');

  const needs = new Map();   // interface id → { fns:Set, load:[], close:[] }
  const need = id => { if (!needs.has(id)) needs.set(id, { roots: new Set(), load: [], close: [] }); return needs.get(id); };
  const bindings = [], unbound = [];

  const setScript = (holder, source, interfaceLevel) => {
    holder.script = { language: holder.script?.language ?? project.primaryLanguage ?? 'fr', ...(holder.script?.target ? { target: holder.script.target } : {}), source };
    void interfaceLevel;
  };

  // 3a. macros affectées aux dessins (boutons, images, formes, groupes)
  for (const iface of interfaces) {
    for (const w of iface.widgets || []) {
      const d = w.excelDrawing; if (!d) continue;
      const refs = [d.macro, ...(d.composite || []).flatMap(function flat(c) { return [c.macro, ...(c.children || []).flatMap(flat)]; })].filter(Boolean);
      if (!refs.length) continue;
      const first = parseMacroReference(refs[0]);
      const distinct = new Set(refs.map(r => String(r).toLowerCase()));
      if (distinct.size > 1) diagnostics.push({ severity: 'warning', code: 'MACRO_BINDING_MULTIPLE', interface: iface.id, widget: w.id, message: `Le dessin « ${w.name} » référence plusieurs macros (${[...distinct].join(', ')}) : la première est liée.` });
      const candidates = procs.filter(p => p.name.toLowerCase() === first.name.toLowerCase() && (!first.module || p.moduleName.toLowerCase() === first.module.toLowerCase()));
      if (candidates.length !== 1) {
        unbound.push({ interface: iface.id, widget: w.id, macro: refs[0] });
        diagnostics.push({ severity: 'error', code: candidates.length ? 'MACRO_BINDING_AMBIGUOUS' : 'MACRO_BINDING_NOT_FOUND', interface: iface.id, widget: w.id, message: `Macro « ${refs[0]} » du dessin « ${w.name} » : ${candidates.length ? 'plusieurs procédures portent ce nom' : 'procédure introuvable dans le projet VBA'} ; composant laissé sans code.` });
        continue;
      }
      const p = candidates[0];
      const replacedAction = w.buttonAction || null;
      need(iface.id).roots.add(p.fnName);
      setScript(w, `${HEADER}\n# Macro VBA « ${p.moduleName}.${p.name} » affectée au dessin « ${d.groupName || d.name || w.name} »\nquand clic\n  ${p.fnName}\n`);
      delete w.buttonAction;
      bindings.push({ interface: iface.id, widget: w.id, text: w.text, trigger: 'clic', macro: `${p.moduleName}.${p.name}`, function: p.fnName, complete: p.complete, ...(replacedAction ? { replacedButtonAction: replacedAction } : {}) });
    }
  }

  // 3b. événements : contrôles de UserForm, classeur, formulaire
  for (const p of procs) {
    const ev = p.event; if (!ev) continue;
    if (ev.scope === 'component') {
      const w = (p.form?.widgets || []).find(x => x.name === ev.control);
      if (!w || !ev.event) { diagnostics.push({ severity: 'warning', code: 'EVENT_COMPONENT_NOT_BOUND', module: p.moduleName, procedure: p.name, message: `Événement « ${p.name} » : ${w ? 'type d\'événement sans équivalent (' + ev.vbaEvent + ')' : 'composant introuvable'} ; non lié.` }); continue; }
      const replaced = w.events || null;
      need(p.form.id).roots.add(p.fnName);
      const word = ev.event === 'click' ? 'clic' : 'changement';
      setScript(w, `${HEADER}\n# Événement VBA « ${p.moduleName}.${p.name} »\nquand ${word}\n  ${p.fnName}\n`);
      delete w.events; delete w.buttonAction;
      bindings.push({ interface: p.form.id, widget: w.id, text: w.text, trigger: word, macro: `${p.moduleName}.${p.name}`, function: p.fnName, complete: p.complete, ...(replaced ? { replacedEvents: replaced } : {}) });
    } else if (ev.scope === 'interface') {
      const targetId = ev.target === 'form' ? p.form?.id : mainId;
      if (!targetId) { diagnostics.push({ severity: 'warning', code: 'EVENT_INTERFACE_NOT_FOUND', module: p.moduleName, procedure: p.name, message: `Événement « ${p.name} » : interface cible introuvable.` }); continue; }
      const n = need(targetId); n.roots.add(p.fnName);
      // Excel déclenche Workbook_BeforeClose à la fermeture du classeur, pas à celle d'un UserForm : quand la page principale est un formulaire,
      // elle n'est appelée que par Application.Quit (voir plus bas) ; sinon elle est liée à la fermeture de la page.
      const onlyByQuit = ev.event === 'close' && /^workbook_beforeclose$/i.test(p.name) && interfaces.find(i => i.id === targetId)?.sourceForm;
      if (!onlyByQuit) (ev.event === 'load' ? n.load : n.close).push(p.fnName);
      if (!onlyByQuit) bindings.push({ interface: targetId, widget: null, trigger: ev.event === 'load' ? 'chargement' : 'fermeture', macro: `${p.moduleName}.${p.name}`, function: p.fnName, complete: p.complete });
    }
  }
  // Workbook_BeforeClose : appelé par Application.Quit ; nécessaire partout où une fonction peut l'appeler.
  if (hasBeforeClose) {
    const bc = byFn.get(macroFunctionName('Workbook_BeforeClose'));
    if (bc) for (const n of needs.values()) if ([...closure([...n.roots])].some(p => p.code.concat(p.helpers.flatMap(h => h.lines)).some(l => l.trim() === bc.fnName))) n.roots.add(bc.fnName);
    bindings.push({ interface: null, widget: null, trigger: 'application-quitter', macro: 'ThisWorkbook.Workbook_BeforeClose', function: bc?.fnName, complete: bc?.complete ?? false, note: 'Appelée avant application-quitter (comme Excel déclenche BeforeClose à la fermeture).' });
  }

  // 4. code des interfaces
  const interfaceCode = [];
  for (const iface of interfaces) {
    const n = needs.get(iface.id); if (!n) continue;
    const fns = closure([...n.roots]);
    const parts = [functionsSource(fns)];
    if (n.load.length) parts.push(`quand chargement\n${n.load.map(f => `  ${f}`).join('\n')}`);
    if (n.close.length) parts.push(`quand fermeture\n${n.close.map(f => `  ${f}`).join('\n')}`);
    const block = `${MACROS_BEGIN}\n${parts.join('\n\n')}\n${MACROS_END}`;
    setScript(iface, mergeBlock(iface.script?.source, block), true);
    interfaceCode.push({ interface: iface.id, functions: fns.map(p => p.fnName) });
  }
  // L'interface active est aussi recopiée à la racine du projet : garder les deux alignés.
  const active = interfaces.find(i => i.id === (project.activeInterfaceId || mainId));
  if (active) { project.widgets = active.widgets; if (active.script) project.script = active.script; }

  // 5. événements issus de l'ancienne extraction « actions déclaratives » : remplacés par le code traduit (sinon activation en double / actions sans conditions)
  const legacy = (project.events || []).length;
  for (const event of project.events || []) event.supersededBy = 'excelTranslation.componentCode';
  if (legacy) diagnostics.push({ severity: 'info', code: 'LEGACY_EVENTS_SUPERSEDED', message: `${legacy} événement(s) « actions déclaratives » de l'import initial conservés pour mémoire mais remplacés par le code BERKIOS CODE traduit : ils ignorent les conditions VBA et ne doivent pas être activés.` });

  const incomplete = procs.filter(p => !p.complete);
  project.excelTranslation = project.excelTranslation || {};
  project.excelTranslation.componentCode = {
    version: 1, generator: 'excel_engine/src/macro-binding.mjs', executesSource: false,
    modules: translated.map(t => ({ name: t.module.name, file: t.module.file, kind: t.module.kind, procedures: t.procedures.map(p => ({ name: p.name, function: p.fnName, kind: p.kind, event: p.event, complete: p.complete,
      code: functionsSource([p]), diagnostics: p.diagnostics })) })),
    bindings, unbound, interfaces: interfaceCode, diagnostics,
    summary: { procedures: procs.length, complete: procs.length - incomplete.length, incomplete: incomplete.map(p => `${p.moduleName}.${p.name}`), bindings: bindings.length, unbound: unbound.length },
  };
  return project.excelTranslation.componentCode;
}

/** Rapport lisible « code VBA → composant / interface » à partir de `excelTranslation.componentCode`. */
export function renderBindingReport(project) {
  const c = project.excelTranslation?.componentCode;
  if (!c) return '# Aucune traduction VBA dans ce projet.\n';
  const name = id => project.interfaces?.find(i => i.id === id)?.name ?? id;
  const widgetLabel = (ifaceId, wid) => {
    const w = project.interfaces?.find(i => i.id === ifaceId)?.widgets?.find(x => x.id === wid);
    return w ? `${w.name}${w.text ? ` « ${String(w.text).trim()} »` : ''}` : wid;
  };
  const L = ['# Rapport de traduction VBA → code de composants', '',
    `${c.summary.procedures} procédure(s) : ${c.summary.complete} traduite(s) complètement, ${c.summary.incomplete.length} à compléter${c.summary.incomplete.length ? ` (${c.summary.incomplete.join(', ')})` : ''} ; ${c.summary.bindings} liaison(s) ; ${c.summary.unbound} macro(s) de dessin sans procédure.`, ''];
  for (const iface of project.interfaces || []) {
    const rows = c.bindings.filter(b => b.interface === iface.id);
    const code = c.interfaces.find(i => i.interface === iface.id);
    if (!rows.length && !code) continue;
    L.push(`## Interface « ${iface.name} » (${iface.id})`, '');
    if (rows.length) {
      L.push('| Composant / événement | Déclencheur | Procédure VBA | Fonction BERKIOS | Complète |', '|---|---|---|---|---|');
      for (const b of rows) L.push(`| ${b.widget ? widgetLabel(iface.id, b.widget) : '(interface)'} | ${b.trigger} | ${b.macro} | \`${b.function}\` | ${b.complete ? 'oui' : 'non'} |`);
      L.push('');
    }
    if (code) L.push(`Fonctions placées dans le code de l'interface : ${code.functions.map(f => `\`${f}\``).join(', ')}.`, '');
  }
  const quit = c.bindings.filter(b => b.trigger === 'application-quitter');
  if (quit.length) L.push('## Appelées par `application-quitter`', '', ...quit.map(b => `- ${b.macro} → \`${b.function}\``), '');
  if (c.unbound.length) L.push('## Macros de dessin introuvables', '', ...c.unbound.map(u => `- ${name(u.interface)} / ${u.widget} : ${u.macro}`), '');
  const bad = c.modules.flatMap(m => m.procedures.filter(p => p.diagnostics.length).map(p => ({ m, p })));
  L.push('## Diagnostics', '', bad.length ? '' : 'Aucun diagnostic de traduction.');
  for (const { m, p } of bad) for (const d of p.diagnostics) L.push(`- ${m.name}.${p.name} — ${d.severity} : ${d.message}`);
  L.push('', '## Correspondance des instructions', '', 'Chaque module est traduit procédure par procédure ; le code BERKIOS généré de chaque procédure figure dans `excelTranslation.componentCode.modules[].procedures[].code`.', '');
  return L.join('\n');
}
