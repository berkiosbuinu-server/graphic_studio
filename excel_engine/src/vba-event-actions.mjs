/**
 * Extracts a deliberately small, non-executing subset of VBA event bodies into
 * allow-listed BERKIOS Excel actions. Dynamic expressions and implicit active
 * sheet references are never guessed.
 */
function literalValue(raw) {
  const value = String(raw).trim().replace(/\s+'[^\n]*$/, '').trim();
  if (/^"(?:[^"]|"")*"$/.test(value)) return { ok: true, value: value.slice(1, -1).replace(/""/g, '"') };
  if (/^(true|false)$/i.test(value)) return { ok: true, value: /^true$/i.test(value) };
  if (/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(value)) return { ok: true, value: Number(value) };
  if (/^\bNothing\b$/i.test(value) || /^\bEmpty\b$/i.test(value)) return { ok: true, value: null };
  return { ok: false };
}

/** Returns safe candidate actions per recognized event procedure. */
export function extractVbaEventActions(source = '', options = {}) {
  const events = [];
  const lines = String(source).replace(/\r\n?/g, '\n').split('\n');
  // Noms des procédures du module : seuls les appels vers elles deviennent des actions `run-procedure`.
  const procedureNames = new Set(lines.map(l => l.trim().match(/^(?:(?:Public|Private|Friend|Static)\s+)?Sub\s+([A-Za-z_]\w*)/i)?.[1]?.toLowerCase()).filter(Boolean));
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const start = line.match(/^(?:(?:Public|Private|Friend|Static)\s+)?(?:Sub|Function)\s+([A-Za-z_]\w*)\s*(?:\((.*?)\))?/i);
    if (start) {
      const name = start[1];
      const isEvent = /^(Workbook_[A-Za-z_]\w*|Worksheet_[A-Za-z_]\w*|UserForm_(Initialize|Terminate|Activate|Deactivate|QueryClose)|[A-Za-z_]\w*_(Click|Change|DblClick|BeforeUpdate|AfterUpdate|Enter|Exit|KeyDown|KeyPress|KeyUp|MouseDown|MouseMove|MouseUp|GotFocus|LostFocus|DropButtonClick|SpinUp|SpinDown|Initialize|Terminate|Activate|Deactivate))$/i.test(name);
      current = isEvent || options.includeProcedures ? { name, trigger: isEvent ? triggerFor(name) : null, actions: [], diagnostics: [], sourceLine: i + 1 } : null;
      if (current) events.push(current);
      continue;
    }
    if (/^End\s+(Sub|Function)$/i.test(line)) { current = null; continue; }
    if (!current || !line || /^'/.test(line)) continue;
    let match;
    // Explicit sheet-qualified cell write: Worksheets("Sales").Range("A1").Value = literal
    match = line.match(/^Worksheets\(\s*['"]([^'"]+)['"]\s*\)\.Range\(\s*['"]([A-Z]{1,3}\d+)['"]\s*\)\.Value\s*=\s*(.+)$/i);
    if (match) {
      const literal = literalValue(match[3]);
      if (literal.ok) current.actions.push({ type: 'excel-write', sheet: match[1], cell: match[2].toUpperCase(), value: literal.value });
      else current.diagnostics.push({ line: i + 1, code: 'VBA_EVENT_DYNAMIC_WRITE', message: 'Écriture VBA dynamique laissée en revue manuelle.', source: line });
      continue;
    }
    // MsgBox "texte littéral" : affichage par le runtime BERKIOS (les options du MsgBox sont ignorées).
    match = line.match(/^MsgBox\s+("(?:[^"]|"")*")\s*(?:,.*)?$/i);
    if (match) { current.actions.push({ type: 'ui-message', message: match[1].slice(1, -1).replace(/""/g, '"') }); continue; }
    // Call Procedure / Procedure : seulement une Sub du même module, sans argument.
    match = line.match(/^(?:Call\s+)?([A-Za-z_]\w*)\s*(?:\(\s*\))?$/i);
    if (match && procedureNames.has(match[1].toLowerCase()) && match[1].toLowerCase() !== current.name.toLowerCase()) {
      current.actions.push({ type: 'run-procedure', name: match[1] });
      continue;
    }
    if (/^Application\.(?:Calculate|CalculateFull|CalculateFullRebuild)\s*$/i.test(line)) {
      current.actions.push({ type: 'excel-recalculate' });
      continue;
    }
    // Safe UserForm property assignment: Me.txtStatus.Value = literal.
    match = line.match(/^Me\.([A-Za-z_]\w*)\.(Value|Text|Caption|Visible|Enabled)\s*=\s*(.+)$/i);
    if (match) {
      const property = match[2].toLowerCase();
      const literal = literalValue(match[3]);
      if (literal.ok && ['value', 'text', 'caption', 'visible', 'enabled'].includes(property)) {
        current.actions.push({ type: 'ui-set-property', componentName: toComponentName(match[1]), property, value: literal.value });
      } else {
        current.diagnostics.push({ line: i + 1, code: 'VBA_EVENT_UI_DYNAMIC_PROPERTY', message: 'Affectation de propriété de contrôle dynamique laissée en revue manuelle.', source: line });
      }
      continue;
    }
    if (/^(?:ActiveSheet|Range\s*\(|Cells\s*\(|Worksheets\s*\().*\.Value\s*=/i.test(line)) {
      current.diagnostics.push({ line: i + 1, code: 'VBA_EVENT_IMPLICIT_SHEET', message: 'Écriture sur feuille active ou adresse dynamique non convertie automatiquement.', source: line });
      continue;
    }
    // Aucun statement de gestion d'événement ne doit disparaître silencieusement.
    if (!/^(?:Dim|Static|Const|Rem\b)/i.test(line)) {
      current.diagnostics.push({ line: i + 1, code: 'VBA_EVENT_STATEMENT_NOT_MAPPED', message: 'Instruction de cet événement conservée dans le code source, mais sans action BERKIOS équivalente validée.', source: line });
    }
  }
  return events.map(event => ({ ...event, actions: event.actions.filter((action, index, all) => all.findIndex(other => JSON.stringify(other) === JSON.stringify(action)) === index), status: 'needs_review' }));
}

function triggerFor(name) {
  if (/^Workbook_Open$/i.test(name)) return 'application.start';
  if (/^Workbook_BeforeClose$/i.test(name)) return 'application.beforeClose';
  if (/^Workbook_SheetChange$|^Worksheet_Change$/i.test(name)) return 'sheet.change';
  if (/^Workbook_SheetActivate$|^Worksheet_Activate$/i.test(name)) return 'sheet.activate';
  if (/^Workbook_SheetSelectionChange$|^Worksheet_SelectionChange$/i.test(name)) return 'sheet.selectionChange';
  if (/^Worksheet_BeforeDoubleClick$/i.test(name)) return 'sheet.doubleClick';
  if (/_(Click|DblClick|DropButtonClick)$/i.test(name)) return 'ui.click';
  if (/_(Change|BeforeUpdate|AfterUpdate|KeyDown|KeyPress|KeyUp|MouseDown|MouseMove|MouseUp|Enter|Exit|GotFocus|LostFocus)$/i.test(name)) return 'ui.change';
  if (/^UserForm_(Initialize|Activate)$/i.test(name)) return 'ui.initialize';
  if (/^UserForm_(Terminate|Deactivate)$/i.test(name)) return 'ui.dispose';
  if (/^UserForm_QueryClose$/i.test(name)) return 'ui.beforeClose';
  if (/^Worksheet_Calculate$|^Workbook_SheetCalculate$/i.test(name)) return 'sheet.calculate';
  if (/^Worksheet_BeforeRightClick$/i.test(name)) return 'sheet.rightClick';
  if (/^Worksheet_FollowHyperlink$/i.test(name)) return 'sheet.followHyperlink';
  if (/^Workbook_BeforeSave$/i.test(name)) return 'application.beforeSave';
  if (/^Workbook_AfterSave$/i.test(name)) return 'application.afterSave';
  if (/^Workbook_NewSheet$/i.test(name)) return 'application.newSheet';
  if (/^Workbook_SheetBeforeDelete$/i.test(name)) return 'application.sheetBeforeDelete';
  return 'vba.event';
}

function toComponentName(name) {
  return String(name).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
}
