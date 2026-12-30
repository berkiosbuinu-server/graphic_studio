/**
 * Hôte « classeur » des commandes BERKIOS CODE « Classeur Excel » (v0.7.245).
 *
 * Implémente `ScriptHost.workbook(action, args)` (voir studio/src/model/component-script.ts) au-dessus d'un projet importé
 * (`project.excelWorkbook.sheets[].cells`, tableaux déclarés dans `project.excelPackage.inventory.sheets[].features.tables`).
 * Aucun code VBA ni JavaScript n'est exécuté : seules les cellules du projet sont lues/écrites.
 *
 * Références : `G7` (feuille active), `FACTURE!G7`, plage `G7:G10`. Lignes de tableau : identifiant `NOMTABLE:n` (n° de ligne de la feuille).
 * Le filtre d'un tableau est un état (`state.filters`) : les cellules ne sont pas modifiées, l'affichage doit le respecter.
 */

const colIndex = letters => [...String(letters).toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const colName = n => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const parseCell = a => { const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(a).trim()); return m ? { c: colIndex(m[1]), r: Number(m[2]) } : null; };
const addr = (c, r) => `${colName(c)}${r}`;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function plain(cell) {
  const v = cell?.value;
  if (v && typeof v === 'object') return v.calculatedValue ?? v.value ?? null;
  return v ?? null;
}
const text = v => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(String(v)) ? String(v).slice(0, 10) : String(v));
const num = v => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null; };

/**
 * Critère d'un filtre automatique (VBA : AutoFilter champ, critère) appliqué à la valeur d'une cellule.
 * Comme Excel : égalité sans tenir compte de la casse ni des espaces autour ; deux nombres sont comparés comme des nombres
 * (« 977084826 » texte saisi dans G6 = 977084826 numérique du tableau) ; jokers « * » et « ? » acceptés.
 * Un critère vide ne masque aucune ligne (zone de saisie pas encore remplie).
 */
export function matchesFilterValue(cellValue, criterion) {
  const want = String(criterion ?? '').trim();
  if (want === '') return true;
  const got = text(cellValue).trim();
  const a = num(got), b = num(want);
  if (a !== null && b !== null) return a === b;
  if (/[*?]/.test(want)) {
    const source = want.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${source}$`, 'i').test(got);
  }
  return got.toLowerCase() === want.toLowerCase();
}

import { appendSheetRow, findSheetRow, updateSheetRow, deleteSheetRow, sheetRowInfo, resolveSheetLink } from './sheet-records.mjs';

export function createWorkbookHost(project, options = {}) {
  const sheets = project.excelWorkbook?.sheets;
  if (!Array.isArray(sheets)) throw new Error('Projet sans classeur importé (excelWorkbook.sheets).');
  const inventory = project.excelPackage?.inventory?.sheets || [];
  const state = { activeSheet: options.activeSheet || sheets.find(s => s.state === 'visible')?.name || sheets[0]?.name, selection: null, filters: {}, exports: [], prints: [], spoken: [], saved: 0,
    app: { visible: true, quit: false, options: {} }, closed: 0 };
  const changed = () => options.onChange?.();
  const sheetOf = name => {
    const s = sheets.find(x => x.name.toLowerCase() === String(name).trim().toLowerCase());
    if (!s) throw new Error(`Feuille introuvable : « ${name} ».`);
    return s;
  };
  const tableDefs = () => inventory.flatMap(inv => (inv.features?.tables || []).map(t => ({ def: t, sheet: inv.name })));
  const tableOf = name => {
    const hit = tableDefs().find(t => String(t.def.name).toLowerCase() === String(name).trim().toLowerCase());
    if (!hit) throw new Error(`Tableau introuvable : « ${name} ».`);
    const [a, b] = hit.def.ref.split(':'); const p = parseCell(a), q = parseCell(b || a);
    return { def: hit.def, sheet: sheetOf(hit.sheet), c1: p.c, header: p.r, c2: q.c, last: q.r };
  };
  const saveRef = (t, last) => { t.def.ref = `${addr(t.c1, t.header)}:${addr(t.c2, last)}`; t.last = last; };
  const ref = text0 => {
    const t = String(text0).trim(); const bang = t.lastIndexOf('!');
    const sheet = bang >= 0 ? sheetOf(t.slice(0, bang).replace(/^'|'$/g, '')) : sheetOf(state.activeSheet);
    const cell = bang >= 0 ? t.slice(bang + 1) : t;
    return { sheet, cell };
  };
  const getCell = (sheet, c, r) => sheet.cells[addr(c, r)];
  const setValue = (sheet, c, r, raw) => {
    const key = addr(c, r);
    const s = String(raw ?? '');
    if (s === '') { delete sheet.cells[key]; return; }
    let cell = sheet.cells[key] || { value: null, type: 'z', numberFormat: null, style: null, hyperlink: null, comment: [] };
    const d = ISO_DATE.exec(s); const n = num(s);
    if (d) { cell = { ...cell, value: `${s}T00:00:00.000Z`, type: 'd', numberFormat: cell.numberFormat || 'm/d/yy' }; }
    else if (n !== null) cell = { ...cell, value: n, type: 'n' };
    else cell = { ...cell, value: s, type: 's' };
    sheet.cells[key] = cell;
    const p = sheet.range?.split(':'); if (p) { const a = parseCell(p[0]), b = parseCell(p[1] || p[0]); if (a && b) sheet.range = `${addr(Math.min(a.c, c), Math.min(a.r, r))}:${addr(Math.max(b.c, c), Math.max(b.r, r))}`; }
  };
  const columnOf = (t, col) => {
    const s = String(col).trim();
    if (/^\d+$/.test(s)) { const i = Number(s); if (i < 1 || t.c1 + i - 1 > t.c2) throw new Error(`Colonne ${i} hors du tableau « ${t.def.name} ».`); return t.c1 + i - 1; }
    const cell = /^\$?[A-Za-z]{1,3}\$?\d+$/.test(s) ? parseCell(s) : null;           // cellule d'en-tête « B9 » (Range.Sort Key)
    if (cell && cell.c >= t.c1 && cell.c <= t.c2) return cell.c;
    for (let c = t.c1; c <= t.c2; c++) if (text(plain(getCell(t.sheet, c, t.header))).trim().toLowerCase() === s.toLowerCase()) return c;
    throw new Error(`Colonne « ${col} » introuvable dans le tableau « ${t.def.name} ».`);
  };
  const dataValues = (t, c) => { const out = []; for (let r = t.header + 1; r <= t.last; r++) out.push(plain(getCell(t.sheet, c, r))); return out; };
  const nums = (t, c) => dataValues(t, c).map(v => (typeof v === 'number' ? v : null)).filter(v => v !== null);
  const fmt = n => (Number.isFinite(n) ? String(Number(n.toPrecision(12))) : '');
  const rowId = (t, r) => `${t.def.name}:${r}`;
  const rowOfId = (t, id) => { const m = /^(.+):(\d+)$/.exec(String(id)); if (!m || m[1].toLowerCase() !== String(t.def.name).toLowerCase()) throw new Error(`Ligne « ${id} » inconnue pour le tableau « ${t.def.name} ».`); return Number(m[2]); };
  const shiftRowsUp = (sheet, from) => {          // supprime la ligne `from` : les lignes dessous remontent
    const next = {};
    for (const [a, cell] of Object.entries(sheet.cells)) { const p = parseCell(a); if (p.r === from) continue; next[addr(p.c, p.r > from ? p.r - 1 : p.r)] = cell; }
    sheet.cells = next;
  };

  const rowNumber = v => { const n = Number(String(v).trim().replace(/^row:/i, '')); if (!Number.isInteger(n) || n < 1) throw new Error(`Numéro de ligne invalide : « ${v} ».`); return n; };
  /** Ajoute une ligne ; `unique` : la première colonne donnée ne doit pas déjà contenir cette valeur. Étend aussi le tableau Excel (ListObject) qui couvre les données. */
  const recordAdd = (sheet, pairs, unique) => {
    const name = sheetOf(sheet).name; const link = resolveSheetLink(project, name);
    const row = appendSheetRow(project, name, pairs, { unique: unique && pairs.length ? [pairs[0]] : [] });
    for (const x of tableDefs()) { const T = tableOf(x.def.name); if (T.sheet.name === name && T.header === link.headerRow && T.last === row - 1) saveRef(T, row); }
    changed(); return String(row);
  };

  // Travail d'impression d'une feuille : zone d'impression importée (print.areas[0]) ou plage utilisée de la feuille.
  const printJobOf = (sheet, file) => {
    const area = sheet.print?.areas?.[0] ?? sheet.range ?? '';
    const base = String(file ?? '').replace(/^.*[\\/]/, '').trim();
    const fileName = base ? (/\.pdf$/i.test(base) ? base : `${base}.pdf`) : `${sheet.name}.pdf`;
    return { sheetName: sheet.name, area: String(area).replace(/\$/g, ''), orientation: sheet.print?.orientation ?? 'portrait', paperSize: sheet.print?.paperSize ?? null, fileName };
  };

  const actions = {
    'sheet.activate': ([name]) => { state.activeSheet = sheetOf(name).name; state.selection = null; },
    'sheet.visibility': ([name, v]) => { const s = sheetOf(name); s.state = v === 'visible' ? 'visible' : v === 'hidden' ? 'hidden' : 'veryHidden'; changed(); },
    // Impression / PDF : le moteur transmet la feuille active, sa zone d'impression (« E2:G36 ») et ses cellules, pour que
    // l'hôte n'imprime QUE la facture (et non toute la fenêtre du Studio ou de l'application).
    'sheet.print': () => {
      const sheet = sheetOf(state.activeSheet); const job = printJobOf(sheet);
      (state.prints ??= []).push({ sheet: sheet.name, area: job.area });
      if (!options.printSheet) throw new Error('Impression non prise en charge ici.');
      options.printSheet(job);
    },
    'sheet.export-pdf': ([file]) => {
      const sheet = sheetOf(state.activeSheet); const job = printJobOf(sheet, file);
      state.exports.push({ file: job.fileName, sheet: sheet.name, area: job.area });
      if (options.exportPdf) options.exportPdf(job.fileName, sheet, job); else if (options.printSheet) options.printSheet(job);
      else throw new Error('Export PDF non pris en charge ici.');
    },
    'cell.write': ([r, v]) => { const { sheet, cell } = ref(r); const p = parseCell(cell); if (!p) throw new Error(`Référence de cellule invalide : « ${r} ».`); setValue(sheet, p.c, p.r, v); options.recalculate?.(); changed(); },
    'cell.read': ([r]) => { const { sheet, cell } = ref(r); const p = parseCell(cell); if (!p) throw new Error(`Référence de cellule invalide : « ${r} ».`); return text(plain(getCell(sheet, p.c, p.r))); },
    'cell.clear': ([r]) => {
      const { sheet, cell } = ref(r); const [a, b] = cell.split(':'); const p = parseCell(a), q = parseCell(b || a);
      if (!p || !q) throw new Error(`Plage invalide : « ${r} ».`);
      for (let rr = Math.min(p.r, q.r); rr <= Math.max(p.r, q.r); rr++) for (let cc = Math.min(p.c, q.c); cc <= Math.max(p.c, q.c); cc++) delete sheet.cells[addr(cc, rr)];
      options.recalculate?.(); changed();
    },
    'cell.select': ([r]) => { const { sheet, cell } = ref(r); state.selection = `${sheet.name}!${cell.toUpperCase()}`; },
    'cell.offset': ([r, dr, dc]) => {
      const { sheet, cell } = ref(r); const p = parseCell(cell); if (!p) throw new Error(`Référence de cellule invalide : « ${r} ».`);
      const c = p.c + Number(dc), rr = p.r + Number(dr); if (c < 1 || rr < 1) throw new Error('Décalage hors de la feuille.');
      return `${sheet.name}!${addr(c, rr)}`;
    },
    'table.count': ([t, col]) => { const T = tableOf(t); return String(nums(T, columnOf(T, col)).length); },
    'table.max': ([t, col]) => { const T = tableOf(t); const v = nums(T, columnOf(T, col)); return v.length ? fmt(Math.max(...v)) : '0'; },
    'table.min': ([t, col]) => { const T = tableOf(t); const v = nums(T, columnOf(T, col)); return v.length ? fmt(Math.min(...v)) : '0'; },
    'table.sum': ([t, col]) => { const T = tableOf(t); return fmt(nums(T, columnOf(T, col)).reduce((a, b) => a + b, 0)); },
    'table.average': ([t, col]) => { const T = tableOf(t); const v = nums(T, columnOf(T, col)); if (!v.length) throw new Error('Moyenne d\'une colonne sans nombre.'); return fmt(v.reduce((a, b) => a + b, 0) / v.length); },
    'table.row-add': ([t]) => {
      const T = tableOf(t); const r = T.last + 1;
      // Comme Excel, les cellules situées sous le tableau descendent d'une ligne.
      const next = {}; for (const [a, cell] of Object.entries(T.sheet.cells)) { const p = parseCell(a); next[addr(p.c, p.r >= r ? p.r + 1 : p.r)] = cell; } T.sheet.cells = next;
      saveRef(T, r); delete state.filters[T.def.name]; changed(); return rowId(T, r);
    },
    'table.cell-write': ([t, id, col, v]) => { const T = tableOf(t); const r = rowOfId(T, id); setValue(T.sheet, columnOf(T, col), r, v); options.recalculate?.(); changed(); },
    'table.find': ([t, col, value]) => {
      const T = tableOf(t); const c = columnOf(T, col); const want = String(value).trim().toLowerCase();
      for (let r = T.header + 1; r <= T.last; r++) if (text(plain(getCell(T.sheet, c, r))).trim().toLowerCase() === want) return `${T.sheet.name}!${addr(c, r)}`;
      return '';
    },
    'row.delete': ([r]) => {
      const { sheet, cell } = ref(r); const p = parseCell(cell); if (!p) throw new Error(`Référence de cellule invalide : « ${r} ».`);
      const hit = tableDefs().map(x => tableOf(x.def.name)).find(T => T.sheet === sheet && p.r > T.header && p.r <= T.last);
      shiftRowsUp(sheet, p.r); if (hit) saveRef(hit, hit.last - 1);
      for (const x of tableDefs()) { const T = tableOf(x.def.name); if (T.sheet === sheet && T !== hit && T.header > p.r) { T.def.ref = `${addr(T.c1, T.header - 1)}:${addr(T.c2, T.last - 1)}`; } }
      options.recalculate?.(); changed();
    },
    // ── Enregistrements d'une feuille (CRUD sans ListObject) : la ligne d'en-têtes donne les noms de colonnes ──
    'record.next': ([sheet]) => String(sheetRowInfo(project, sheetOf(sheet).name).nextRow),
    'record.count': ([sheet]) => String(sheetRowInfo(project, sheetOf(sheet).name).count),
    'record.find': ([sheet, ...pairs]) => { const hit = findSheetRow(project, sheetOf(sheet).name, pairs); return hit === null ? '' : String(hit); },
    'record.add': ([sheet, ...pairs]) => recordAdd(sheet, pairs, false),
    'record.add-unique': ([sheet, ...pairs]) => recordAdd(sheet, pairs, true),
    'record.update': ([sheet, row, ...pairs]) => {
      const name = sheetOf(sheet).name; updateSheetRow(project, name, rowNumber(row), pairs); changed();
    },
    'record.delete': ([sheet, row]) => {
      const name = sheetOf(sheet).name; const link = resolveSheetLink(project, name); const n = rowNumber(row);
      deleteSheetRow(project, name, n);
      for (const x of tableDefs()) { const T = tableOf(x.def.name); if (T.sheet.name === name && T.header === link.headerRow && T.last >= n && T.last > T.header) saveRef(T, T.last - 1); }
      changed();
    },
    'table.sort': ([t, col, order]) => {
      const T = tableOf(t); const key = columnOf(T, col); const rows = [];
      for (let r = T.header + 1; r <= T.last; r++) { const cells = []; for (let c = T.c1; c <= T.c2; c++) cells.push(getCell(T.sheet, c, r)); rows.push(cells); }
      const k = key - T.c1; const dir = order === 'desc' ? -1 : 1;
      const cmp = (x, y) => { const a = plain(x[k]), b = plain(y[k]); const ea = a === null || a === '', eb = b === null || b === ''; if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1; // vides en dernier
        const na = typeof a === 'number', nb = typeof b === 'number'; if (na && nb) return (a - b) * dir; if (na !== nb) return (na ? -1 : 1) * dir; return String(a).localeCompare(String(b), 'fr', { sensitivity: 'base' }) * dir; };
      rows.map((cells, i) => ({ cells, i })).sort((x, y) => cmp(x.cells, y.cells) || x.i - y.i).forEach((row, i) => row.cells.forEach((cell, j) => { const a = addr(T.c1 + j, T.header + 1 + i); if (cell) T.sheet.cells[a] = cell; else delete T.sheet.cells[a]; }));
      options.recalculate?.(); changed();
    },
    'table.filter': ([t, col, value]) => { const T = tableOf(t); state.filters[T.def.name] = { column: columnOf(T, col), value: String(value) }; changed(); },
    'table.filter-clear': ([t]) => { delete state.filters[tableOf(t).def.name]; changed(); },
    'workbook.save': () => { state.saved++; options.save?.(); },
    'workbook.path': () => options.path ?? '',
    'app.quit': () => { state.app.quit = true; options.quit?.(); },
    'app.visible': ([v]) => { state.app.visible = v === 'true'; options.setVisible?.(state.app.visible); },
    'app.option': ([name, v]) => { state.app.options[name] = v === 'true'; options.setOption?.(name, v === 'true'); },
    'app.speak': ([t]) => { state.spoken.push(t); options.speak?.(t); },
    'form.close': () => { state.closed++; options.closeInterface?.(); },
  };
  /** Lignes visibles d'un tableau compte tenu de son filtre (numéros de ligne de la feuille). */
  const visibleRows = name => { const T = tableOf(name); const f = state.filters[T.def.name]; const out = []; for (let r = T.header + 1; r <= T.last; r++) if (!f || matchesFilterValue(plain(getCell(T.sheet, f.column, r)), f.value)) out.push(r); return out; };
  /**
   * Filtre actif du tableau dont la plage commence à `range` (« B9:J13 » ou « B9 ») sur la feuille `sheetName`, ou null.
   * C'est ce que l'affichage (composant tableau du Studio) applique aux lignes : { table, header (texte d'en-tête de la colonne filtrée), value, matches(valeur) }.
   */
  const filterOfRange = (sheetName, range) => {
    const start = String(range ?? '').split(':')[0].replace(/\$/g, '').toUpperCase();
    for (const { def, sheet } of tableDefs()) {
      const f = state.filters[def.name];
      if (!f || String(sheet).toLowerCase() !== String(sheetName).toLowerCase()) continue;
      if (String(def.ref).split(':')[0].replace(/\$/g, '').toUpperCase() !== start) continue;
      const T = tableOf(def.name);
      return { table: def.name, header: text(plain(getCell(T.sheet, f.column, T.header))).trim(), value: f.value, matches: v => matchesFilterValue(v, f.value) };
    }
    return null;
  };
  return {
    state, visibleRows, filterOfRange,
    setActiveSheet: name => { state.activeSheet = sheetOf(name).name; },
    /** À brancher sur ScriptHost.workbook. */
    workbook(action, args) {
      const fn = actions[action];
      if (!fn) throw new Error(`Action de classeur non prise en charge : « ${action} ».`);
      return fn(args);
    },
  };
}
