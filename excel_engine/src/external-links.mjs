/**
 * Classeurs liés (références externes) pour l'import Excel et le runtime autonome.
 *
 * Dans un .xlsx, une formule comme =[1]Budget!B2 pointe vers l'entrée n°1 de
 * <externalReferences> ; le classeur contient le chemin de la cible et un CACHE des
 * dernières valeurs lues par Excel (xl/externalLinks/externalLinkN.xml).
 *
 * Modèle BERKIOS (excelWorkbook.externalWorkbooks[]) :
 *   { index, id, fileName, target, source, sheetNames, sheets:[{ name, cells:{A1:{value,type}} }], updatedAt }
 * `source` dit d'où viennent les valeurs : 'excel-cache' (cache du classeur importé),
 * 'linked-file' (classeur lié fourni à l'import), 'linked-project' / 'manual' (mise à jour du runtime).
 *
 * Rien n'est jamais lu depuis le chemin d'origine du lien : l'application convertie reste autonome
 * et ne touche au disque que pour des fichiers que l'on lui fournit explicitement.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readZipEntries } from './zip-reader.mjs';

const decodeXml = s => String(s ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function attributes(text) {
  const out = {};
  for (const m of String(text).matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = decodeXml(m[3] ?? m[4]);
  return out;
}

/** Nom de fichier d'une cible de lien : file:///C:\Data\Budget%202026.xlsx → « Budget 2026.xlsx ». */
export function externalFileName(target) {
  let text = String(target ?? '').trim();
  try { text = decodeURIComponent(text); } catch { /* cible non encodée */ }
  text = text.replace(/[?#].*$/, '');
  const last = text.split(/[\\/]/).filter(Boolean).pop() || text;
  return last.replace(/^\[|\]$/g, '');
}

const columnNumber = letters => [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

function convertCachedValue(type, text) {
  switch (type) {
    case 'b': return { value: text === '1' || /^true$/i.test(text), type: 'b' };
    case 'e': return { value: text, type: 'e' };
    case 'str': case 's': case 'inlineStr': return { value: text, type: 's' };
    default: {
      const n = Number(text);
      return Number.isFinite(n) && text.trim() !== '' ? { value: n, type: 'n' } : { value: text, type: 's' };
    }
  }
}

/** Analyse xl/externalLinks/externalLinkN.xml : noms de feuilles, noms définis, cache de cellules. */
export function parseExternalLinkXml(xml) {
  const sheetNames = [...xml.matchAll(/<sheetName\b([^>]*?)\/?>/g)].map(m => attributes(m[1]).val ?? '');
  const sheets = sheetNames.map(name => ({ name, cells: {}, refreshError: false }));
  for (const m of xml.matchAll(/<sheetData\b([^>]*?)(?:\/>|>([\s\S]*?)<\/sheetData>)/g)) {
    const attrs = attributes(m[1]);
    const sheet = sheets[Number(attrs.sheetId)];
    if (!sheet) continue;
    if (attrs.refreshError === '1' || attrs.refreshError === 'true') sheet.refreshError = true;
    for (const c of (m[2] || '').matchAll(/<cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/cell>)/g)) {
      const a = attributes(c[1]);
      if (!a.r || !/^[A-Za-z]{1,3}\d+$/.test(a.r)) continue;
      const v = /<v>([\s\S]*?)<\/v>|<v\/>/.exec(c[2] || '');
      if (!v || v[1] === undefined) continue; // cellule vide dans le cache
      sheet.cells[a.r.toUpperCase()] = convertCachedValue(a.t || 'n', decodeXml(v[1]));
    }
  }
  const definedNames = [...xml.matchAll(/<definedName\b([^>]*?)\/?>/g)].map(m => { const a = attributes(m[1]); return { name: a.name, refersTo: a.refersTo ?? null }; }).filter(n => n.name);
  return { sheetNames, sheets, definedNames };
}

/**
 * Lit les liens externes d'un ensemble d'entrées ZIP déjà extraites (Map nom → Buffer).
 * L'index [n] des formules est la position dans <externalReferences> de workbook.xml.
 */
export function parseExternalLinkEntries(entries) {
  const text = name => (entries.has(name) ? entries.get(name).toString('utf8') : null);
  const diagnostics = [];
  const workbookXml = text('xl/workbook.xml') || '';
  const workbookRels = text('xl/_rels/workbook.xml.rels') || '';
  const relTargets = new Map();
  for (const m of workbookRels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) { const a = attributes(m[1]); if (a.Id && a.Target) relTargets.set(a.Id, a.Target); }
  const normalize = t => (t.startsWith('/') ? t.slice(1) : `xl/${t}`.replace(/\/\.\//g, '/'));
  let parts = [...workbookXml.matchAll(/<externalReference\b([^>]*?)\/?>/g)]
    .map(m => relTargets.get(attributes(m[1])['r:id']))
    .filter(Boolean).map(normalize);
  if (!parts.length) {
    parts = [...entries.keys()].filter(n => /^xl\/externalLinks\/externalLink\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  }
  const workbooks = [];
  parts.forEach((part, i) => {
    const xml = text(part);
    const index = i + 1;
    if (xml === null) { diagnostics.push({ code: 'EXTERNAL_LINK_PART_MISSING', severity: 'warning', message: `Lien externe [${index}] : partie ${part} absente de l’archive.` }); return; }
    if (!/<externalBook\b/.test(xml)) {
      diagnostics.push({ code: 'EXTERNAL_LINK_KIND_UNSUPPORTED', severity: 'warning', message: `Lien externe [${index}] : seuls les liens vers un classeur (externalBook) sont pris en charge ; les liens DDE et OLE ne le sont pas.` });
      return;
    }
    const relsName = part.replace(/([^/]+)$/, '_rels/$1.rels');
    let target = null;
    for (const m of (text(relsName) || '').matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
      const a = attributes(m[1]);
      if (/externalLinkPath$/.test(a.Type || '') || (!target && a.Target)) target = a.Target ?? null;
    }
    const parsed = parseExternalLinkXml(xml);
    workbooks.push({
      index, id: `external_${index}`, fileName: externalFileName(target) || `lien_${index}`, target,
      source: 'excel-cache', updatedAt: null,
      sheetNames: parsed.sheetNames, sheets: parsed.sheets.map(({ name, cells }) => ({ name, cells })),
      definedNames: parsed.definedNames,
      ...(parsed.sheets.some(s => s.refreshError) ? { refreshErrorSheets: parsed.sheets.filter(s => s.refreshError).map(s => s.name) } : {}),
    });
  });
  return { workbooks, diagnostics };
}

/** Lit les liens externes d'un .xlsx/.xlsm. Le format binaire .xls n'est pas analysé. */
export function readExternalLinks(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.xlsx' && ext !== '.xlsm') {
    return { workbooks: [], diagnostics: ext === '.xls' ? [{ code: 'EXTERNAL_LINK_XLS_NOT_READ', severity: 'info', message: 'Format .xls : les liens externes ne sont pas lus. Enregistrez le classeur en .xlsx pour les importer.' }] : [] };
  }
  const entries = readZipEntries(fs.readFileSync(filePath), name => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|externalLinks\/.+)$/.test(name));
  return parseExternalLinkEntries(entries);
}

/** Valeur simple d'une cellule de classeur importé : la valeur recalculée si elle existe, sinon la valeur Excel. */
function plainValue(cell) {
  const v = cell?.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if (v.calculationStatus === 'calculated' && 'calculatedValue' in v) return v.calculatedValue;
    return 'value' in v ? v.value : null;
  }
  return v ?? null;
}
const typeOf = value => (typeof value === 'number' ? 'n' : typeof value === 'boolean' ? 'b' : typeof value === 'string' && /^#(N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)$/.test(value) ? 'e' : 's');

/** Instantané de feuilles (excelWorkbook.sheets d'un classeur ou d'un projet) sous forme de feuilles d'un classeur lié. */
export function snapshotSheets(sheets) {
  return (sheets || []).map(sheet => {
    const cells = {};
    for (const [address, cell] of Object.entries(sheet.cells || {})) {
      const value = plainValue(cell);
      if (value === null || value === undefined || value === '') continue;
      cells[address.toUpperCase()] = { value: value instanceof Date ? value.toISOString() : value, type: value instanceof Date ? 'd' : typeOf(value) };
    }
    return { name: sheet.name, cells };
  });
}

/** Normalise des feuilles fournies à la main : tableau de feuilles ou { Feuille: { A1: valeur } }. */
export function normalizeLinkedSheets(data) {
  if (Array.isArray(data)) return data.map(s => ({ name: String(s.name), cells: Object.fromEntries(Object.entries(s.cells || {}).map(([a, v]) => [a.toUpperCase(), v && typeof v === 'object' && 'value' in v ? { value: v.value, type: v.type || typeOf(v.value) } : { value: v, type: typeOf(v) }])) }));
  return Object.entries(data || {}).map(([name, cells]) => ({ name, cells: Object.fromEntries(Object.entries(cells || {}).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([a, v]) => [a.toUpperCase(), { value: v, type: typeOf(v) }])) }));
}

/** Retrouve un classeur lié depuis le jeton d'une formule : « 1 », « Budget.xlsx », chemin complet. */
export function findExternalWorkbook(workbooks, token) {
  if (!Array.isArray(workbooks) || token === null || token === undefined) return undefined;
  const text = String(token).trim();
  if (/^\d+$/.test(text)) return workbooks.find(w => w.index === Number(text));
  const name = externalFileName(text).toLowerCase();
  return workbooks.find(w => String(w.fileName).toLowerCase() === name);
}

/** Jetons de classeurs externes utilisés par une liste de formules (AST déjà analysé). */
export function externalBooksInAst(ast, walk) {
  const books = new Set();
  walk(ast, n => { if ((n.t === 'ref' || n.t === 'name') && n.book !== null && n.book !== undefined) books.add(String(n.book)); });
  return [...books];
}
