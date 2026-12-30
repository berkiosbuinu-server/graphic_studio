/** Traducteur statique d'un sous-ensemble VBA vers une représentation BERKIOS.
 * Ne compile ni n'exécute jamais le code source. Les instructions inconnues restent en diagnostic.
 */
const EVENT_PATTERNS = [
  [/^Workbook_Open$/i, 'application.start'],
  [/^Workbook_BeforeClose$/i, 'application.beforeClose'],
  [/^Workbook_SheetChange$/i, 'sheet.change'],
  [/^Workbook_SheetActivate$/i, 'sheet.activate'],
  [/^Workbook_SheetSelectionChange$/i, 'sheet.selectionChange'],
  [/^Worksheet_Change$/i, 'sheet.change'],
  [/^Worksheet_SelectionChange$/i, 'sheet.selectionChange'],
  [/^Worksheet_BeforeDoubleClick$/i, 'sheet.doubleClick'],
  [/^Worksheet_Activate$/i, 'sheet.activate'],
  [/^Worksheet_Calculate$/i, 'sheet.calculate'],
  [/^Worksheet_BeforeRightClick$/i, 'sheet.rightClick'],
  [/^Worksheet_FollowHyperlink$/i, 'sheet.followHyperlink'],
  [/^Workbook_BeforeSave$/i, 'application.beforeSave'],
  [/^Workbook_AfterSave$/i, 'application.afterSave'],
  [/^Workbook_NewSheet$/i, 'application.newSheet'],
  [/^Workbook_SheetBeforeDelete$/i, 'application.sheetBeforeDelete'],
  [/^UserForm_Initialize$/i, 'ui.initialize'],
  [/^UserForm_Terminate$/i, 'ui.dispose'],
  [/^UserForm_QueryClose$/i, 'ui.beforeClose'],
  [/^[A-Za-z_]\w*_(Click|DblClick|DropButtonClick)$/i, 'ui.click'],
  [/^[A-Za-z_]\w*_(Change|BeforeUpdate|AfterUpdate|Enter|Exit|KeyDown|KeyPress|KeyUp|MouseDown|MouseMove|MouseUp|GotFocus|LostFocus)$/i, 'ui.change'],
];
function eventFor(name) {
  const known = EVENT_PATTERNS.find(([pattern]) => pattern.test(name))?.[1];
  if (known) return known;
  if (/^Workbook_/i.test(name)) return 'application.event';
  if (/^Worksheet_/i.test(name)) return 'sheet.event';
  if (/^UserForm_/i.test(name)) return 'ui.event';
  if (/^[A-Za-z_]\w*_/i.test(name)) return 'ui.event';
  return null;
}
function cleanExpr(expr) {
  return String(expr).trim()
    .replace(/\bAndAlso\b/gi, 'et').replace(/\bOrElse\b/gi, 'ou')
    .replace(/\bAnd\b/gi, 'et').replace(/\bOr\b/gi, 'ou').replace(/\bNot\b/gi, 'non ')
    .replace(/<>/g, '!=').replace(/\bTrue\b/gi, 'vrai').replace(/\bFalse\b/gi, 'faux')
    .replace(/\bNothing\b/gi, 'vide').replace(/\bNull\b/gi, 'vide').replace(/\bIs Nothing\b/gi, 'est vide')
    .replace(/\bMe\./gi, 'formulaire.').replace(/\bThisWorkbook\b/gi, 'classeur_courant')
    .replace(/\bApplication\.Now\b/gi, 'date_heure_actuelle()')
    .replace(/\bUCase\$/gi, 'majuscule').replace(/\bLCase\$/gi, 'minuscule')
    .replace(/\bLen\(/gi, 'longueur(').replace(/\bCStr\(/gi, 'texte(')
    .replace(/\bCLng\(/gi, 'entier(').replace(/\bCDbl\(/gi, 'nombre(')
    .replace(/\bCInt\(/gi, 'entier(').replace(/\bRound\(/gi, 'arrondir(')
    .replace(/\bAbs\(/gi, 'absolu(').replace(/\bTrim\$/gi, 'supprimer_espaces');
}
function parseParams(raw) {
  return (raw || '').split(',').map(p => p.trim()
    .replace(/^(ByVal|ByRef|Optional|ParamArray)\s+/i, '')
    .replace(/\s+As\s+.+$/i, '').replace(/\s*=.*$/, ''))
    .filter(Boolean).join(', ');
}
function safeName(name) { return String(name).replace(/\bAs\s+(String|Long|Integer|Double|Single|Boolean|Date|Variant|Currency|Object)\b/ig, '').trim(); }

// VBA autorise les commentaires inline, les instructions séparées par ':' et
// les continuations de ligne '_'. On les normalise sans couper les chaînes.
function splitOutsideStrings(text, delimiter) {
  const parts = []; let start = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      if (quoted && text[i + 1] === '"') { i++; continue; }
      quoted = !quoted;
    } else if (!quoted && text[i] === delimiter) {
      parts.push(text.slice(start, i)); start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
function logicalStatements(source) {
  const physical = String(source).replace(/\r\n?/g, '\n').split('\n');
  const result = []; let pending = '', firstLine = 1;
  for (let i = 0; i < physical.length; i++) {
    let part = physical[i];
    if (!pending) firstLine = i + 1;
    // Retirer les commentaires apostrophe uniquement hors chaîne.
    const commentParts = splitOutsideStrings(part, "'");
    part = commentParts[0];
    const continued = /\s_\s*$/.test(part);
    part = part.replace(/\s_\s*$/, '').trim();
    pending += (pending ? ' ' : '') + part;
    if (continued) continue;
    for (const statement of splitOutsideStrings(pending, ':')) {
      const clean = statement.trim();
      if (clean) result.push({ text: clean, line: firstLine });
    }
    pending = '';
  }
  if (pending.trim()) result.push({ text: pending.trim(), line: firstLine });
  return result;
}

export function translateVba(source = '', options = {}) {
  const lines = logicalStatements(source);
  const code = [], diagnostics = [], procedures = [], events = [];
  let current = null, forStack = [], ifDepth = 0, selectDepth = 0, whileDepth = 0;
  const diag = (line, code, message, original) => diagnostics.push({ line, code, message, source: original });
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].text, sourceLine = lines[i].line, s = raw.trim();
    if (!s || /^Rem\s+/i.test(s) || /^Attribute\b/i.test(s) || /^Option\s+/i.test(s) || /^#If\b/i.test(s) || /^#End If\b/i.test(s)) continue;
    let m;
    if ((m = s.match(/^(?:(Public|Private|Friend|Static)\s+)?(Sub|Function)\s+([A-Za-z_]\w*)\s*(?:\((.*?)\))?/i))) {
      const name = m[3], eventType = eventFor(name);
      current = { name, kind: m[2].toLowerCase(), eventType, sourceLine };
      procedures.push(current);
      if (eventType) events.push({ name, type: eventType, sourceLine, status: 'translated-with-review' });
      code.push(`fonction ${name}(${parseParams(m[4])}) # type_source: ${m[2].toLowerCase()}`);
      if (eventType) code.push(`# événement BERKIOS : ${eventType}`);
      continue;
    }
    if (/^End\s+(Sub|Function)$/i.test(s)) {
      while (forStack.length) { diag(sourceLine, 'VBA_LOOP_UNCLOSED', 'Boucle For sans Next correspondant.', s); forStack.pop(); code.push('fin pour'); }
      while (ifDepth > 0) { diag(sourceLine, 'VBA_IF_UNCLOSED', 'Bloc If sans End If correspondant.', s); ifDepth--; code.push('fin si'); }
      code.push('fin fonction'); current = null; continue;
    }
    if (/^(Dim|Private|Public|Static)\s+/i.test(s)) {
      const decl = s.replace(/^(Dim|Private|Public|Static)\s+/i, '').split(',');
      for (const part of decl) { const v = part.trim().match(/^([A-Za-z_]\w*)(?:\s*\(.*?\))?(?:\s+As\s+(\w+))?/i); if (v) code.push(`soit ${v[1]} = vide # type_source: ${v[2] || 'Variant'}`); }
      continue;
    }
    if ((m = s.match(/^Const\s+([A-Za-z_]\w*)\s*(?:As\s+\w+\s*)?=\s*(.+)$/i))) { code.push(`constante ${m[1]} = ${cleanExpr(m[2])}`); continue; }
    if ((m = s.match(/^ReDim\s+(?:Preserve\s+)?([A-Za-z_]\w*)\s*\((.*)\)$/i))) { code.push(`redimensionner ${m[1]}(${cleanExpr(m[2])})`); diag(sourceLine, 'VBA_ARRAY_REVIEW', 'Tableau redimensionné : vérifier les bornes et la conservation des données.', s); continue; }
    if ((m = s.match(/^Erase\s+([A-Za-z_]\w*)$/i))) { code.push(`effacer ${m[1]}`); continue; }
    if (/^Set\s+/i.test(s)) { const set = s.replace(/^Set\s+/i, ''); const a = set.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/); if (a) { code.push(`definir ${a[1]} = ${cleanExpr(a[2])}`); continue; } }
    if ((m = s.match(/^Range\(\s*["']([^"']+)["']\s*\)\.Value\s*=\s*(.+)$/i))) { code.push(`cellule "${m[1]}" = ${cleanExpr(m[2])}`); continue; }
    if ((m = s.match(/^Range\(\s*["']([^"']+)["']\s*\)\.Value\s*$/i))) { code.push(`lire_cellule "${m[1]}"`); diag(sourceLine, 'VBA_READ_VALUE_CONTEXT', 'Lecture de cellule extraite sans contexte d’affectation; validation nécessaire.', s); continue; }
    if ((m = s.match(/^Cells\(\s*(\d+)\s*,\s*(\d+)\s*\)\.Value\s*=\s*(.+)$/i))) { code.push(`cellule_ligne_colonne ${m[1]}, ${m[2]} = ${cleanExpr(m[3])}`); continue; }
    if ((m = s.match(/^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)\s*=\s*(.+)$/))) { code.push(`definir_propriete ${m[1]} = ${cleanExpr(m[2])}`); diag(sourceLine, 'VBA_OBJECT_PROPERTY_REVIEW', 'Affectation de propriété objet convertie comme candidate; vérifier le contrôle ou l’objet cible.', s); continue; }
    if ((m = s.match(/^MsgBox\s+(.+)$/i))) { code.push(`afficher ${cleanExpr(m[1])}`); continue; }
    if ((m = s.match(/^Debug\.Print\s+(.+)$/i))) { code.push(`journaliser ${cleanExpr(m[1])}`); continue; }
    if ((m = s.match(/^If\s+(.+?)\s+Then$/i))) { code.push(`si ${cleanExpr(m[1])}`); ifDepth++; continue; }
    if (/^ElseIf\s+/i.test(s)) { code.push(`sinon_si ${cleanExpr(s.replace(/^ElseIf\s+/i, '').replace(/\s+Then$/i, ''))}`); continue; }
    if (/^Else$/i.test(s)) { code.push('sinon'); continue; }
    if (/^End If$/i.test(s)) { code.push('fin si'); ifDepth = Math.max(0, ifDepth - 1); continue; }
    if ((m = s.match(/^For\s+Each\s+([A-Za-z_]\w*)\s+In\s+(.+)$/i))) {
      code.push(`pour chaque ${m[1]} dans ${cleanExpr(m[2])}`); forStack.push({ variable: m[1], line: sourceLine, each: true }); diag(sourceLine, 'VBA_FOREACH_REVIEW', 'Boucle For Each traduite comme candidate; vérifier le type de collection et son ordre d’itération.', s); continue;
    }
    if ((m = s.match(/^For\s+([A-Za-z_]\w*)\s*=\s*(.+?)\s+To\s+(.+?)(?:\s+Step\s+(.+))?$/i))) {
      code.push(`pour ${m[1]} de ${cleanExpr(m[2])} à ${cleanExpr(m[3])}${m[4] ? ` pas ${cleanExpr(m[4])}` : ''}`); forStack.push({ variable: m[1], line: sourceLine }); diag(sourceLine, 'VBA_LOOP_REVIEW', 'Boucle traduite en syntaxe BERKIOS candidate; valider les bornes et la sémantique avant exécution.', s); continue;
    }
    if ((m = s.match(/^Next(?:\s+([A-Za-z_]\w*))?$/i))) {
      if (!forStack.length) diag(sourceLine, 'VBA_NEXT_WITHOUT_FOR', 'Next sans For correspondant.', s);
      else { const loop = forStack.pop(); if (m[1] && m[1].toLowerCase() !== loop.variable.toLowerCase()) diag(sourceLine, 'VBA_NEXT_VARIABLE_MISMATCH', `Next ${m[1]} ne correspond pas à For ${loop.variable}.`, s); code.push('fin pour'); }
      continue;
    }
    if ((m = s.match(/^Do While\s+(.+)$/i))) { code.push(`pendant-que ${cleanExpr(m[1])}`); diag(sourceLine, 'VBA_DO_LOOP_REVIEW', 'Vérifier que la boucle possède une condition de sortie et ne peut pas bloquer le runtime.', s); continue; }
    if (/^Loop(?:\s+While\s+.+)?$/i.test(s)) { code.push('fin pendant-que'); continue; }
    if ((m = s.match(/^If\s+(.+?)\s+Then\s+(.+)$/i))) { const action = m[2].match(/^MsgBox\s+(.+)$/i) ? `afficher ${cleanExpr(m[2].replace(/^MsgBox\s+/i, ''))}` : m[2].match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/) ? `definir ${m[2].match(/^([A-Za-z_]\w*)/)[1]} = ${cleanExpr(m[2].replace(/^[A-Za-z_]\w*\s*=\s*/, ''))}` : `# action à examiner : ${m[2]}`; code.push(`si ${cleanExpr(m[1])} alors ${action}`); if (action.startsWith('#')) diag(sourceLine, 'VBA_INLINE_IF_REVIEW', 'Action du If monoligne conservée pour validation.', s); continue; }
    if ((m = s.match(/^Select Case\s+(.+)$/i))) { code.push(`selon ${cleanExpr(m[1])}`); selectDepth++; continue; }
    if ((m = s.match(/^Case\s+Else$/i))) { code.push('cas sinon'); continue; }
    if ((m = s.match(/^Case\s+(.+)$/i))) { code.push(`cas ${cleanExpr(m[1])}`); continue; }
    if (/^End Select$/i.test(s)) { code.push('fin selon'); selectDepth = Math.max(0, selectDepth - 1); continue; }
    if ((m = s.match(/^While\s+(.+)$/i))) { code.push(`pendant-que ${cleanExpr(m[1])}`); whileDepth++; continue; }
    if (/^Wend$/i.test(s)) { code.push('fin pendant-que'); whileDepth = Math.max(0, whileDepth - 1); continue; }
    if ((m = s.match(/^Do Until\s+(.+)$/i))) { code.push(`pendant-que non (${cleanExpr(m[1])})`); diag(sourceLine, 'VBA_DO_LOOP_REVIEW', 'Boucle Do Until traduite; vérifier sa condition de sortie.', s); continue; }
    if ((m = s.match(/^Do\s*$/i))) { code.push('repeter'); diag(sourceLine, 'VBA_DO_LOOP_REVIEW', 'Boucle Do sans condition initiale; vérifier Loop While/Until.', s); continue; }
    if ((m = s.match(/^Loop\s+(While|Until)\s+(.+)$/i))) { code.push(`jusqua ${m[1].toLowerCase() === 'until' ? '' : 'non '}${cleanExpr(m[2])}`); continue; }
    if (/^Exit\s+(Sub|Function)$/i.test(s)) { code.push('quitter_procedure'); continue; }
    if (/^Exit\s+For$/i.test(s)) { code.push('quitter_boucle'); continue; }
    if ((m = s.match(/^MsgBox\s+(.+)$/i))) { code.push(`afficher ${cleanExpr(m[1])}`); continue; }
    if ((m = s.match(/^InputBox\s*\((.*)\)$/i))) { code.push(`demander_saisie(${cleanExpr(m[1])})`); continue; }
    if ((m = s.match(/^Application\.Wait\s+(.+)$/i))) { code.push(`attendre(${cleanExpr(m[1])})`); diag(sourceLine, 'VBA_RUNTIME_REVIEW', 'Temporisation à adapter au runtime BERKIOS.', s); continue; }
    if ((m = s.match(/^(?:ActiveSheet|Worksheets\(\s*["']([^"']+)["']\s*\))\.Range\(\s*["']([^"']+)["']\s*\)\.Value\s*=\s*(.+)$/i))) { code.push(`cellule ${JSON.stringify(m[2])} de ${JSON.stringify(m[1] || 'feuille_active')} = ${cleanExpr(m[3])}`); continue; }
    if ((m = s.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/))) { code.push(`definir ${m[1]} = ${cleanExpr(m[2])}`); continue; }
    if (/^(Exit\s+(Sub|Function|For|Do)|On Error|GoTo|GoSub|Resume|CreateObject|Shell\b|Kill\b|Open\s+.+\s+For\s+)/i.test(s)) {
      diag(sourceLine, 'VBA_UNSAFE_OR_CONTROL_FLOW', 'Instruction de contrôle ou accès système non converti automatiquement.', s);
      code.push(`# À examiner manuellement : ${s}`); continue;
    }
    if (/^(Call\s+)?[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?(?:\s+.+|\(.*\))?$/.test(s)) {
      diag(sourceLine, 'VBA_CALL_REVIEW', 'Appel VBA non traduit : vérifier la bibliothèque et les effets de bord.', s);
      code.push(`# Appel à convertir : ${s}`); continue;
    }
    diag(sourceLine, 'VBA_UNSUPPORTED', 'Instruction VBA non convertie automatiquement.', s);
    code.push(`# VBA à examiner : ${s}`);
  }
  if (current) diag(String(source).replace(/\r\n?/g, '\n').split('\n').length, 'VBA_PROCEDURE_UNCLOSED', `La procédure ${current.name} ne se termine pas par End Sub/End Function.`, '');
  for (const loop of forStack) diag(loop.line, 'VBA_LOOP_UNCLOSED', `Boucle For ${loop.variable} sans Next correspondant.`, '');
  if (!procedures.length && String(source).trim()) diagnostics.push({ code: 'VBA_NO_PROCEDURES', message: 'Aucune procédure Sub ou Function détectée dans la source fournie.' });
  return {
    source, berkios: code.join('\n'), status: diagnostics.length ? 'needs_review' : 'translated',
    procedures, events, diagnostics,
    dialect: 'berkios-source-fr', sourceName: options.sourceName || null,
    coverage: { procedures: procedures.length, events: events.length, translatedLines: code.filter(line => !line.startsWith('#')).length, diagnosticCount: diagnostics.length, complete: diagnostics.length === 0 },
    execution: { safe: false, executable: false, reason: 'Traduction statique uniquement : le code généré doit être validé et lié aux capacités autorisées du runtime BERKIOS.' }
  };
}
