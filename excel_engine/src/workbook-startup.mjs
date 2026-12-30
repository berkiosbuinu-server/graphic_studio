/** Corps des procédures `Sub` d'un module VBA : Map nom (minuscules) → texte. Lecture statique, rien n'est exécuté. */
export function extractProcedureBodies(source) {
  const procedures = new Map();
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  let current = null; let body = [];
  for (const line of lines) {
    const start = /^\s*(?:(?:Private|Public|Friend|Static)\s+)?Sub\s+(\w+)\s*(?:\([^)]*\))?/i.exec(line);
    if (start && !current) { current = start[1]; body = []; continue; }
    if (current && /^\s*End\s+Sub\b/i.test(line)) { procedures.set(current.toLowerCase(), body.join('\n')); current = null; continue; }
    if (current) body.push(line);
  }
  return procedures;
}

/** Analyse statiquement l'entrée du classeur : aucune macro n'est exécutée. */
export function detectWorkbookStartup(modules = [], userForms = []) {
  const formNames = new Map(userForms.map(form => [String(form.name).toLowerCase(), form.name]));
  const workbookModule = modules.find(module => /^ThisWorkbook$/i.test(module.name) || (module.kind === 'document' && /workbook/i.test(module.name)));
  const procedures = new Map();
  for (const module of modules) {
    for (const [name, body] of extractProcedureBodies(module.source)) procedures.set(name, { body, module: module.name });
  }
  const visited = new Set();
  const scan = (body, depth = 0) => {
    if (depth > 5) return null;
    const show = /\b([A-Za-z_]\w*)\s*\.\s*Show\b/i.exec(body);
    if (show && formNames.has(show[1].toLowerCase())) return { kind: 'userform', name: formNames.get(show[1].toLowerCase()), evidence: show[0] };
    const activate = /(?:ThisWorkbook\s*\.\s*)?(?:Worksheets|Sheets)\s*\(\s*["']([^"']+)["']\s*\)\s*\.Activate\b/i.exec(body);
    if (activate) return { kind: 'worksheet', name: activate[1], evidence: activate[0] };
    for (const call of body.matchAll(/\b(?:Call\s+)?([A-Za-z_]\w*)\s*(?:\(\s*\))?/gi)) {
      const name = call[1].toLowerCase();
      if (!procedures.has(name) || visited.has(name)) continue;
      visited.add(name);
      const found = scan(procedures.get(name).body, depth + 1);
      if (found) return { ...found, viaProcedure: call[1] };
    }
    return null;
  };
  const entryCandidates = [];
  if (workbookModule) {
    const workbookProcedures = extractProcedureBodies(workbookModule.source);
    for (const key of ['workbook_open', 'workbook_activate', 'workbook_add']) {
      if (workbookProcedures.has(key)) entryCandidates.push({ event: key, body: workbookProcedures.get(key), module: workbookModule.name });
    }
  }
  const autoOpen = procedures.get('auto_open');
  if (autoOpen) entryCandidates.push({ event: 'auto_open', body: autoOpen.body, module: autoOpen.module });
  for (const entry of entryCandidates) {
    visited.clear();
    const target = scan(entry.body);
    if (target) return { detected: true, entryPoint: entry.event, sourceModule: entry.module, target, confidence: target.kind === 'userform' ? 'high' : 'medium', status: 'needs_review' };
  }
  return { detected: false, entryPoint: null, sourceModule: workbookModule?.name || null, target: null, confidence: 'none', status: 'needs_review',
    note: 'Aucune ouverture explicite de formulaire ou activation de feuille détectée dans Workbook_Open/Workbook_Activate/Auto_Open. Vérifier les appels indirects, rubans et macros de démarrage.' };
}

