/**
 * Générateur d'interfaces BERKIOS à partir d'un classeur Excel analysé (v0.7.150).
 *
 * Chaque feuille devient une interface ; chaque UserForm exporté (.frm) devient une interface modale.
 * Le rôle d'une feuille est DÉDUIT de sa structure, jamais de macros exécutées :
 *   - « table »     : ligne d'en-têtes + lignes de données  → modèle de données SQLite + tableau + formulaire de saisie
 *   - « report »    : en-têtes dont plusieurs « Total… »    → critères de filtre + indicateurs + tableau de détail
 *   - « dashboard » : paires libellé / formule              → cartes KPI (liées aux modèles quand le calcul est exact)
 *   - « text »      : texte seul (page d'accueil, mode d'emploi) → étiquettes
 *   - « grid »      : en-têtes + cellules calculées          → tableau en lecture seule
 *
 * Navigation entre interfaces (v0.7.244) — `navigation` :
 *   - « auto »   : une barre latérale BERKIOS est ajoutée à chaque interface-feuille (comportement historique) ;
 *   - « manual » : aucune barre, aucun contenu injecté ; chaque feuille garde sa mise en page d'origine (tableaux et
 *                  cellules à leur position réelle, grâce aux axes `layouts[feuille].axes`) et la navigation vient des
 *                  boutons dessinés par l'utilisateur dans le classeur.
 *
 * Module pur, sans dépendance : il est copié à l'identique dans studio/src/ (un test vérifie l'égalité).
 * Rien n'est exécuté : les formules et le VBA sont seulement lus comme du texte.
 */

const CANVAS_W = 1280;
const MIN_CANVAS_H = 800;
const BACKGROUND = '#f8fafc';
const BRAND = '#1f4e78';
const MAX_SEED_ROWS = 10000;

const SMALL_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', 'd', 'l']);

/* ------------------------------------------------------------------ utilitaires */

/** Identifiant interne : minuscules, chiffres, underscore (identique à sanitizeName du Studio). */
export function sanitizeId(value, fallback = 'champ') {
  const s = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!s) return fallback;
  return /^[0-9]/.test(s) ? `c_${s}` : s;
}

/** « TableauDeBord » → « Tableau de bord » ; « Date_Inscription » → « Date inscription » ; « ID_Client » → « ID client ». */
export function prettify(raw) {
  const spaced = String(raw ?? '').trim()
    .replace(/([a-zà-ÿ])([A-ZÀ-Ý])/g, '$1 $2')
    .replace(/[_]+/g, ' ');
  const words = spaced.split(/\s+/).filter(Boolean);
  return words.map((w, i) => {
    if (/^[A-ZÀ-Ý0-9]{2,}$/.test(w)) return w;
    const lower = w.toLowerCase();
    if (i > 0) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w)).join(' ');
}

function colIndex(letters) { return [...String(letters).toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0); }
function colName(n) { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
function parseAddress(address) { const m = /^([A-Z]+)(\d+)$/i.exec(address); return m ? { c: colIndex(m[1]), r: Number(m[2]) } : null; }

function plainCell(cell) {
  const raw = cell?.value;
  const nf = cell?.numberFormat ?? null;
  const style = cell?.style ?? null;
  if (raw && typeof raw === 'object' && !(raw instanceof Date)) {
    return { value: raw.calculatedValue ?? raw.value ?? null, formula: raw.formula ?? null, nf, style };
  }
  return { value: raw ?? null, formula: null, nf, style };
}

/** Grille éparse : Map<ligne, Map<colonne, cellule>> sans les cellules vides. */
function buildGrid(sheet) {
  const rows = new Map();
  for (const [address, cell] of Object.entries(sheet.cells || {})) {
    const pos = parseAddress(address);
    if (!pos) continue;
    const c = plainCell(cell);
    if ((c.value === null || c.value === undefined || c.value === '') && !c.formula) continue;
    if (!rows.has(pos.r)) rows.set(pos.r, new Map());
    rows.get(pos.r).set(pos.c, { ...c, address, col: pos.c, row: pos.r });
  }
  return rows;
}

function displayText(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value === null || value === undefined) return '';
  return String(value);
}

/* ------------------------------------------------------------------ preuves tirées des formules */

/**
 * Cherche, dans toutes les formules, les critères littéraux appliqués à une colonne :
 * SUMIF(Transactions!D:D,"DEPOT",…) prouve que Transactions!D contient les valeurs « DEPOT » / « RETRAIT ».
 */
function collectCriteriaEvidence(sheets) {
  const evidence = new Map();
  const re = /(?:SUMIF|COUNTIF|AVERAGEIF)\(\s*(?:'([^']+)'|([A-Za-z0-9_\u00C0-\u00FF.]+))!\$?([A-Z]{1,3})\$?\d*(?::\$?[A-Z]{1,3}\$?\d*)?\s*[,;]\s*"([^"]+)"/gi;
  for (const sheet of sheets) {
    for (const cell of Object.values(sheet.cells || {})) {
      const f = plainCell(cell).formula;
      if (!f) continue;
      for (const m of f.matchAll(re)) {
        const key = `${m[1] ?? m[2]}!${m[3].toUpperCase()}`;
        if (!evidence.has(key)) evidence.set(key, []);
        if (!evidence.get(key).includes(m[4])) evidence.get(key).push(m[4]);
      }
    }
  }
  return evidence;
}

/* ------------------------------------------------------------------ analyse d'une feuille */

const REPORT_NAME = /rapport|report|bilan|synth[eè]se|statistique/i;

function analyzeSheet(sheet) {
  const rows = buildGrid(sheet);
  const rowNums = [...rows.keys()].sort((a, b) => a - b);
  const formulaCells = [];
  for (const r of rows.values()) for (const c of r.values()) if (c.formula) formulaCells.push(c);
  const asHeader = (r) => {
    const cells = [...r.values()].sort((a, b) => a.col - b.col);
    const ok = cells.length >= 2
      && cells.every((c) => !c.formula && typeof c.value === 'string' && c.value.trim() && c.value.length <= 60)
      && cells.every((c, i) => i === 0 || c.col === cells[i - 1].col + 1);
    return ok ? cells : null;
  };
  let headerRow = null; let header = null;
  for (const n of rowNums) { const h = asHeader(rows.get(n)); if (h) { headerRow = n; header = h; break; } }
  const dataRows = header ? rowNums.filter((n) => n > headerRow) : [];
  const dataHasFormula = dataRows.some((n) => [...rows.get(n).values()].some((c) => c.formula));
  let kind;
  if (header) {
    const totals = header.filter((c) => /^total\b/i.test(c.value)).length;
    if (REPORT_NAME.test(sheet.name) || totals >= 2) kind = 'report';
    else kind = dataHasFormula ? 'grid' : 'table';
  } else if (formulaCells.length) kind = 'dashboard';
  else if (rowNums.length) kind = 'text';
  else kind = 'empty';
  return { sheet, rows, rowNums, header, headerRow, dataRows, kind, formulaCells };
}

/* ------------------------------------------------------------------ modèles de données */

const DEFAULT_OPTIONS = { sexe: ['M', 'F'], genre: ['M', 'F'], statut: ['ACTIF', 'INACTIF'] };
const DROPDOWN_NAMES = /^(sexe|genre|statut|type|etat|categorie|civilite|devise|role)$/;

function inferField(header, name, samples, evidenceOptions, ctx, sheetName) {
  const nums = samples.length > 0 && samples.every((s) => typeof s.value === 'number');
  const dateByFormat = samples.some((s) => s.value instanceof Date || (s.nf && /[dmy]{1,4}[/\-.][dmy]{1,4}/i.test(s.nf)));
  let kind = 'text';
  if (/date.*(heure|time)|datetime|horodat|timestamp/.test(name)) kind = 'datetime';
  else if (/^(heure|time)$/.test(name)) kind = 'time';
  else if (/^date|_date(_|$)|naissance|echeance/.test(name) || dateByFormat) kind = 'date';
  else if (/mail|courriel/.test(name)) kind = 'email';
  else if (/telephone|phone|gsm|mobile|^tel(_|$)/.test(name)) kind = 'phone';
  else if (nums || /(^|_)(montant|prix|total|solde|somme|quantite|qte|qty|nombre|nb|taux|age|salaire|cout|valeur|amount|price|poids|taille)(_|$)/.test(name)) kind = 'number';
  let options;
  if (evidenceOptions?.length) { kind = 'dropdown'; options = [...evidenceOptions]; }
  else if (kind === 'text' && DROPDOWN_NAMES.test(name) && DEFAULT_OPTIONS[name]) {
    kind = 'dropdown'; options = [...DEFAULT_OPTIONS[name]];
    ctx.assumptions.push({ sheet: sheetName, field: name, code: 'DEFAULT_OPTIONS', message: `Liste de choix « ${options.join(' / ')} » proposée par défaut pour « ${header} » : le classeur ne la définit pas. À vérifier.` });
  }
  const typeByKind = { text: 'TEXT', number: 'number', date: 'DATE', datetime: 'DATETIME', time: 'TIME', email: 'EMAIL', phone: 'PHONE', dropdown: 'DROPDOWN' };
  const field = { name, type: typeByKind[kind], description: `Colonne « ${header} » de la feuille ${sheetName}` };
  if (options) field.options = options;
  return { field, kind, options };
}

function coerceSeed(value, kind) {
  if (value === null || value === undefined || value === '') return null;
  if (kind === 'number') { const n = Number(value); return Number.isFinite(n) ? n : null; }
  if (value instanceof Date) return kind === 'datetime' ? value.toISOString() : value.toISOString().slice(0, 10);
  return String(value);
}

function buildModel(info, evidence, ctx) {
  const { sheet, rows, header, dataRows } = info;
  const id = sanitizeId(sheet.name, 'modele');
  const used = new Set();
  const columns = [];
  const fields = [];
  header.forEach((h, idx) => {
    let name = sanitizeId(h.value);
    while (used.has(name)) name = `${name}_${idx + 1}`;
    used.add(name);
    const samples = dataRows.map((n) => rows.get(n).get(h.col)).filter(Boolean);
    const inferred = inferField(h.value, name, samples, evidence.get(`${sheet.name}!${colName(h.col)}`), ctx, sheet.name);
    if (idx === 0 && /^(id|code|numero|num|no)(_|$)|(^|_)id$/.test(name)) {
      inferred.field.required = true; inferred.field.primaryKey = true;
    }
    fields.push(inferred.field);
    columns.push({ col: h.col, header: h.value, name, label: prettify(h.value), kind: inferred.kind, options: inferred.options, primaryKey: inferred.field.primaryKey === true });
  });
  const model = { id, name: sheet.name, persistence: 'sqlite', fields };
  const pk = fields.find((f) => f.primaryKey);
  const seed = [];
  for (const n of dataRows.slice(0, MAX_SEED_ROWS)) {
    const record = {};
    for (const col of columns) {
      const v = coerceSeed(rows.get(n).get(col.col)?.value, col.kind);
      if (v !== null) record[col.name] = v;
    }
    if (!Object.keys(record).length) continue;
    if (pk && (record[pk.name] === undefined || String(record[pk.name]).trim() === '')) {
      ctx.diagnostics.push({ code: 'SEED_ROW_SKIPPED', sheet: sheet.name, row: n, message: `Ligne ${n} ignorée : la clé « ${pk.name} » est vide.` });
      continue;
    }
    seed.push(record);
  }
  if (seed.length) model.seed = seed;
  return { model, columns };
}

function buildRelations(models) {
  const relations = [];
  for (const parent of models) {
    const pk = parent.model.fields.find((f) => f.primaryKey);
    if (!pk) continue;
    for (const child of models) {
      if (child === parent) continue;
      const fk = child.model.fields.find((f) => !f.primaryKey && f.name === pk.name);
      if (!fk) continue;
      relations.push({
        id: `rel_${parent.model.id}_${child.model.id}`, name: `${parent.model.name} → ${child.model.name}`,
        parentModelId: parent.model.id, parentField: pk.name, childModelId: child.model.id, childField: fk.name,
        type: 'one-to-many', enforceIntegrity: false, cascadeUpdate: false, cascadeDelete: false, joinType: 1,
      });
    }
  }
  return relations;
}

/* ------------------------------------------------------------------ constructeur d'interface */

class Builder {
  constructor(id) { this.id = id; this.widgets = []; this.names = new Set(); }
  add(type, name, text, x, y, width, height, extra = {}) {
    const base = sanitizeId(name, 'composant');
    let n = base; let i = 2;
    while (this.names.has(n)) n = `${base}_${i++}`;
    this.names.add(n);
    const widget = { id: `${this.id}__${n}`, type, name: n, text, x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), visible: true, locked: false, style: {}, ...extra };
    this.widgets.push(widget);
    return widget;
  }
}

function addNav(b, nav, currentId) {
  // Menu latéral BERKIOS : une colonne stable à gauche, le contenu commence à droite.
  const sidebarWidth = 224;
  b.add('panel', 'menu_lateral', 'Navigation', 0, 0, sidebarWidth, MIN_CANVAS_H, {
    style: { background: '#17365d', color: '#ffffff', borderColor: '#17365d', radius: 0 },
  });
  b.add('label', 'menu_titre', 'MENU', 18, 20, sidebarWidth - 36, 34, {
    style: { fontSize: 16, fontWeight: 'bold', color: '#ffffff' },
  });
  let y = 68;
  for (const item of nav) {
    const current = item.id === currentId;
    b.add('button', `nav_${item.key}`, item.label, 12, y, sidebarWidth - 24, 40, {
      style: current ? { background: '#1570ef', color: '#ffffff', radius: 7, fontWeight: 'bold', align: 'left' } : { background: '#24496f', color: '#ffffff', radius: 7, align: 'left' },
      buttonAction: { type: 'open-interface', targetInterfaceId: item.id },
          });
    y += 48;
  }
  return { top: 24, left: sidebarWidth + 24, sidebarWidth, bottom: Math.max(MIN_CANVAS_H, y + 24) };
}

const CARD = { background: '#ffffff', borderColor: '#e2e8f0', borderWidth: 1, radius: 10 };

/* ------------------------------------------------------------------ pages « texte » */

function buildText(b, info, top) {
  let y = top; let first = true; let prev = null;
  for (const n of info.rowNums) {
    const text = [...info.rows.get(n).values()].sort((a, c) => a.col - c.col).map((c) => displayText(c.value)).join('  ');
    if (prev !== null && n - prev > 1) y += 14;
    prev = n;
    if (first) { b.add('label', `ligne_${n}`, text, 32, y, 1100, 48, { style: { fontSize: 28, fontWeight: 'bold', color: BRAND } }); y += 64; first = false; continue; }
    const heading = text.length <= 40 && !/^\d+[.)]/.test(text) && !/[.:]$/.test(text);
    const h = heading ? 34 : Math.max(30, Math.ceil(text.length / 120) * 24 + 8);
    b.add('label', `ligne_${n}`, text, 32, y, 1100, h, { style: heading ? { fontSize: 20, fontWeight: 'bold', color: '#1e293b' } : { fontSize: 15, color: '#334155' } });
    y += h + 8;
  }
  return y;
}

/* ------------------------------------------------------------------ tableaux de bord */

const RANGE_RE = /^(?:'([^']+)'|([^'!()]+))!\$?([A-Z]{1,3})\$?(\d*)(?::\$?([A-Z]{1,3})\$?(\d*))?$/i;
const AGGREGATIONS = { SUM: 'sum', AVERAGE: 'avg', MIN: 'min', MAX: 'max' };

function parseRange(text) {
  const m = RANGE_RE.exec(text.trim());
  if (!m) return null;
  const col = colIndex(m[3]);
  if (m[5] && colIndex(m[5]) !== col) return null;
  return { sheet: m[1] ?? m[2], col, r1: m[4] ? Number(m[4]) : null, r2: m[6] ? Number(m[6]) : null };
}

function splitArgs(s) {
  const out = []; let depth = 0; let quote = false; let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"') quote = !quote;
    if (quote) continue;
    if (s[i] === '(') depth++;
    if (s[i] === ')') depth--;
    if ((s[i] === ',' || s[i] === ';') && depth === 0) { out.push(s.slice(start, i).trim()); start = i + 1; }
  }
  out.push(s.slice(start).trim());
  return out;
}

/**
 * Traduit la formule d'une cellule de tableau de bord en KPI lié à un modèle quand le calcul est EXACT.
 * Sinon : statut « needs_review » ; la correspondance détectée est conservée dans le mapping pour une prise en charge ultérieure.
 */
function mapKpi(item, modelsBySheet, labelByAddress) {
  const formula = item.cell.formula;
  const mapping = { label: item.label, cell: `${item.sheetName}!${item.cell.address}`, formula: formula ?? null, status: 'needs_review' };
  if (!formula) { mapping.status = 'static'; return { props: { kpiValue: typeof item.cell.value === 'number' ? item.cell.value : 0 }, mapping }; }
  let e = formula.replace(/^=/, '').trim();
  const wrapped = /^MAX\(\s*0\s*[,;](.*)\)$/i.exec(e);
  if (wrapped) e = wrapped[1].trim();
  let minus = 0;
  const minusMatch = /^(.*\))\s*-\s*(\d+)$/.exec(e);
  if (minusMatch) { e = minusMatch[1].trim(); minus = Number(minusMatch[2]); }
  const fn = /^([A-Z]+)\((.*)\)$/is.exec(e);
  const fallback = () => ({ props: { kpiValue: typeof item.cell.value === 'number' ? item.cell.value : 0, kpiUnit: '⚠ à vérifier' }, mapping });
  if (fn) {
    const name = fn[1].toUpperCase();
    const args = splitArgs(fn[2]);
    if (['COUNTA', 'COUNT', ...Object.keys(AGGREGATIONS)].includes(name) && args.length === 1) {
      const range = parseRange(args[0]);
      const target = range && modelsBySheet.get(range.sheet);
      if (target) {
        const column = target.columns.find((c) => c.col === range.col);
        const firstData = target.headerRow + 1;
        const bodyOnly = (range.r1 === null && minus === 1) || (range.r1 === firstData && minus === 0);
        const wholeColumn = range.r1 === null || range.r1 >= firstData;
        if (name === 'COUNTA' && column && bodyOnly) {
          Object.assign(mapping, { status: 'bound', model: target.model.id, aggregation: 'count' });
          return { props: { kpiDataModelId: target.model.id, kpiAggregation: 'count' }, mapping };
        }
        if (AGGREGATIONS[name] && column && wholeColumn && minus === 0) {
          Object.assign(mapping, { status: 'bound', model: target.model.id, field: column.name, aggregation: AGGREGATIONS[name] });
          return { props: { kpiDataModelId: target.model.id, kpiField: column.name, kpiAggregation: AGGREGATIONS[name] }, mapping };
        }
      }
    }
    if (['SUMIF', 'COUNTIF'].includes(name) && args.length >= 2) {
      const criteria = parseRange(args[0]);
      const literal = /^"(.*)"$/.exec(args[1]);
      const target = criteria && modelsBySheet.get(criteria.sheet);
      const filterColumn = target?.columns.find((c) => c.col === criteria.col);
      if (target && filterColumn && literal) {
        const sumRange = args[2] ? parseRange(args[2]) : null;
        const sumColumn = sumRange && sumRange.sheet === criteria.sheet ? target.columns.find((c) => c.col === sumRange.col) : null;
        Object.assign(mapping, {
          model: target.model.id, aggregation: name === 'SUMIF' ? 'sum' : 'count', ...(sumColumn ? { field: sumColumn.name } : {}),
          filter: { field: filterColumn.name, equals: literal[1] },
          reason: 'Le KPI du Studio ne sait pas filtrer les enregistrements (somme conditionnelle) : valeur à relier manuellement.',
        });
        return fallback();
      }
    }
  }
  // Soustraction de deux cellules du tableau de bord : contrôle de cohérence sur les libellés.
  const sub = /^\$?([A-Z]+)\$?(\d+)\s*-\s*\$?([A-Z]+)\$?(\d+)$/i.exec(e);
  if (sub) {
    const l1 = labelByAddress.get(`${sub[1].toUpperCase()}${sub[2]}`) ?? '';
    const l2 = labelByAddress.get(`${sub[3].toUpperCase()}${sub[4]}`) ?? '';
    mapping.reason = `Calcul entre cellules (« ${l1} » − « ${l2} »).`;
    if (/^(nombre|nb)\b/i.test(l1) && /solde|total|montant/i.test(item.label)) {
      mapping.suspect = true;
      mapping.reason += ` Formule suspecte dans le classeur source : soustraire « ${l2} » d'un « ${l1} » n'a pas de sens ; l'intention probable est « Total des dépôts − Total des retraits ».`;
    }
    return fallback();
  }
  mapping.reason = mapping.reason ?? 'Formule non traduite en KPI exact.';
  return fallback();
}

function buildDashboard(b, info, top, ctx, modelsBySheet) {
  let y = top;
  const labelByAddress = new Map();
  const items = [];
  info.rowNums.forEach((n, index) => {
    const cells = [...info.rows.get(n).values()].sort((a, c) => a.col - c.col);
    if (index === 0 && cells.length === 1 && !cells[0].formula && typeof cells[0].value === 'string') {
      b.add('label', 'titre', cells[0].value, 32, y, 1100, 48, { style: { fontSize: 28, fontWeight: 'bold', color: BRAND } });
      y += 68; return;
    }
    const label = cells.find((c) => !c.formula && typeof c.value === 'string');
    const value = label && cells.find((c) => c.col > label.col && (c.formula || typeof c.value === 'number'));
    if (label && value) labelByAddress.set(value.address, label.value);
    if (label && value) items.push({ label: label.value, cell: value, sheetName: info.sheet.name });
  });
  const reviews = [];
  items.forEach((item, i) => {
    const { props, mapping } = mapKpi(item, modelsBySheet, labelByAddress);
    const col = i % 3; const row = Math.floor(i / 3);
    const w = b.add('kpi', `kpi_${sanitizeId(item.label)}`, item.label, 32 + col * 412, y + row * 144, 392, 124, { style: { ...CARD }, ...props });
    mapping.interface = b.id; mapping.widget = w.name;
    ctx.kpiMappings.push(mapping);
    if (mapping.status === 'needs_review') {
      reviews.push(item.label);
      ctx.diagnostics.push({ code: mapping.suspect ? 'SOURCE_FORMULA_SUSPECT' : 'KPI_NEEDS_REVIEW', sheet: info.sheet.name, cell: item.cell.address, message: `« ${item.label} » : ${mapping.reason}` });
    }
  });
  y += Math.ceil(items.length / 3) * 144 + 8;
  if (reviews.length) {
    b.add('label', 'note_indicateurs', `⚠ Indicateurs à compléter : ${reviews.join(', ')}. Leur calcul (filtre ou calcul entre cellules) n'est pas encore pris en charge automatiquement.`, 32, y, 1216, 48, { style: { fontSize: 13, color: '#b54708' } });
    y += 56;
  }
  return y;
}

/* ------------------------------------------------------------------ formulaire de saisie d'un modèle */

const INPUT_KIND = { text: 'text', number: 'number', date: 'date', datetime: 'text', time: 'time', email: 'email', phone: 'tel' };

function fieldPlaceholder(col) { return col.kind === 'datetime' ? `${col.label} (AAAA-MM-JJ HH:MM)` : col.label; }

function addFieldWidget(b, col, prefix, x, y, w) {
  if (col.kind === 'dropdown') return b.add('dropdown', `${prefix}_${col.name}`, col.label, x, y, w, 42, { options: col.options ?? [] });
  const extra = { inputKind: INPUT_KIND[col.kind] ?? 'text' };
  if (col.primaryKey) extra.validation = { required: true, message: `${col.label} obligatoire.` };
  return b.add('input', `${prefix}_${col.name}`, fieldPlaceholder(col), x, y, w, 42, extra);
}

function buildTable(b, info, built, top) {
  const { model, columns } = built;
  const cols = columns.length > 11 ? 2 : 1;
  const formW = cols === 2 ? 560 : 380;
  const tableW = 1216 - formW - 24;
  const formX = 32 + tableW + 24;
  const rowsPerCol = Math.ceil(columns.length / cols);
  const formBottom = top + 52 + rowsPerCol * 50 + 70;
  const tableH = Math.max(420, formBottom - top - 56);
  b.add('label', 'titre', prettify(info.sheet.name), 32, top, tableW, 44, { style: { fontSize: 26, fontWeight: 'bold', color: BRAND } });
  b.add('table', `tableau_${model.id}`, prettify(info.sheet.name), 32, top + 56, tableW, tableH, {
    tableColumns: columns.map((c) => c.name), tableSearchable: true, tableSortable: true, tableEditable: true,
    binding: { modelId: model.id, field: columns[0].name, direction: 'read' },
  });
  const singular = prettify(info.sheet.name).replace(/s$/i, '');
  b.add('label', 'titre_saisie', `Ajouter : ${singular.toLowerCase()}`, formX, top, formW, 36, { style: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' } });
  const fieldW = (formW - (cols - 1) * 12) / cols;
  columns.forEach((col, i) => {
    const c = Math.floor(i / rowsPerCol); const r = i % rowsPerCol;
    addFieldWidget(b, col, 'saisie', formX + c * (fieldW + 12), top + 48 + r * 50, fieldW);
  });
  const by = top + 48 + rowsPerCol * 50 + 8;
  const values = Object.fromEntries(columns.map((c) => [c.name, `{{saisie_${c.name}}}`]));
  b.add('button', 'enregistrer', 'Enregistrer', formX, by, (formW - 12) * 0.6, 44, {
    style: { background: '#1570ef', color: '#ffffff', radius: 8, fontWeight: 'bold', align: 'center' },
    events: [{ event: 'click', actions: [{ type: 'data-create', modelId: model.id, values }] }],
  });
  b.add('button', 'effacer', 'Effacer', formX + (formW - 12) * 0.6 + 12, by, (formW - 12) * 0.4, 44, {
    style: { background: '#e2e8f0', color: '#1e293b', radius: 8, align: 'center' }, buttonAction: { type: 'reset-form' },
  });
  return by + 60;
}

/* ------------------------------------------------------------------ rapports */

function buildReport(b, info, built, top, ctx) {
  const header = info.header;
  const isOutput = (h) => /^(total|solde|somme|nombre|moyenne|nb)\b/i.test(h.value);
  const outputs = header.filter(isOutput);
  const filters = header.filter((h) => !isOutput(h));
  let match = null; let best = 0;
  for (const candidate of built) {
    const hits = filters.filter((f) => candidate.model.fields.some((fl) => fl.name === sanitizeId(f.value))).length;
    if (hits > best) { best = hits; match = candidate; }
  }
  let y = top;
  b.add('label', 'titre', prettify(info.sheet.name), 32, y, 900, 44, { style: { fontSize: 26, fontWeight: 'bold', color: BRAND } });
  y += 60;
  b.add('label', 'titre_criteres', 'Critères', 32, y, 300, 30, { style: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' } });
  y += 36;
  const fw = Math.min(270, Math.floor((1216 - 180) / Math.max(1, filters.length)) - 12);
  filters.forEach((f, i) => {
    const name = sanitizeId(f.value);
    const field = match?.model.fields.find((fl) => fl.name === name);
    const col = { name, label: prettify(f.value), kind: field?.options?.length ? 'dropdown' : /^date/.test(name) ? 'date' : 'text', options: field?.options, primaryKey: false };
    addFieldWidget(b, col, 'critere', 32 + i * (fw + 12), y, fw);
  });
  b.add('button', 'actualiser', 'Actualiser', 32 + filters.length * (fw + 12), y, 140, 42, {
    style: { background: '#1570ef', color: '#ffffff', radius: 8, fontWeight: 'bold', align: 'center' }, buttonAction: { type: 'refresh-data' },
  });
  y += 66;
  outputs.forEach((o, i) => {
    b.add('kpi', `kpi_${sanitizeId(o.value)}`, prettify(o.value), 32 + i * 412, y, 392, 124, { style: { ...CARD }, kpiValue: 0, kpiUnit: '⚠ à vérifier' });
  });
  if (outputs.length) y += 144;
  if (match) {
    b.add('table', `detail_${match.model.id}`, `Détail : ${prettify(match.model.name)}`, 32, y, 1216, 360, {
      tableColumns: match.columns.map((c) => c.name), tableSearchable: true, tableSortable: true,
      binding: { modelId: match.model.id, field: match.columns[0].name, direction: 'read' },
    });
    y += 376;
  }
  b.add('label', 'note_rapport', `⚠ Les ${outputs.length ? 'totaux' : 'résultats'} de cette page (filtrés par période, client et type) ne sont pas calculés automatiquement : la logique du rapport (macro VBA du classeur d'origine) n'a pas été importée.`, 32, y, 1216, 48, { style: { fontSize: 13, color: '#b54708' } });
  ctx.diagnostics.push({ code: 'REPORT_LOGIC_NOT_IMPORTED', sheet: info.sheet.name, message: `Rapport « ${info.sheet.name} » : critères et indicateurs générés, mais le calcul filtré n'est pas relié.` });
  return y + 56;
}

function buildReadOnlyTable(b, info, top) {
  b.add('label', 'titre', prettify(info.sheet.name), 32, top, 900, 44, { style: { fontSize: 26, fontWeight: 'bold', color: BRAND } });
  const text = info.dataRows.map((n) => info.header.map((h) => displayText(info.rows.get(n).get(h.col)?.value)).join(';')).join('\n');
  b.add('table', 'tableau', prettify(info.sheet.name), 32, top + 60, 1216, 480, { tableColumns: info.header.map((h) => h.value), tableRowsText: text, tableSearchable: true, tableSortable: true });
  return top + 560;
}

/* ------------------------------------------------------------------ mode « manual » : interface telle qu'importée */

const MAX_MANUAL_CELLS = 4000;
const fontPx = (points) => Math.round(Number(points) * 4 / 3);

function parseRangeBox(range) {
  const [a, b = a] = String(range).split(':');
  const p1 = parseAddress(String(a).replace(/\$/g, '')), p2 = parseAddress(String(b).replace(/\$/g, ''));
  return p1 && p2 ? { c1: Math.min(p1.c, p2.c), c2: Math.max(p1.c, p2.c), r1: Math.min(p1.r, p2.r), r2: Math.max(p1.r, p2.r) } : null;
}

/** Texte affiché d'une cellule (valeur calculée) avec les formats courants : pourcentage, décimales, milliers, dates. */
function formatCellText({ value, nf }) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) {
    const iso = value.toISOString();
    return /h{1,2}:m/i.test(nf || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}` : `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  }
  if (typeof value === 'boolean') return value ? 'VRAI' : 'FAUX';
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);
  const format = String(nf || '');
  const decimals = /0\.(0+)/.exec(format)?.[1].length ?? (/%/.test(format) ? 0 : (Number.isInteger(value) ? 0 : null));
  const scaled = /%/.test(format) ? value * 100 : value;
  let text = decimals === null ? String(scaled) : scaled.toFixed(decimals);
  if (/#,##0|# ##0/.test(format)) { const [int, dec] = text.split('.'); text = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (dec ? `,${dec}` : ''); }
  else text = text.replace('.', ',');
  if (/%/.test(format)) text += ' %';
  return text;
}

/** Style de composant BERKIOS déduit du style de cellule Excel (police, gras, couleur, fond, alignement). */
function manualCellStyle(cell, plain) {
  const style = {};
  const s = cell?.style;
  if (s?.font) {
    if (s.font.sz) style.fontSize = fontPx(s.font.sz);
    if (s.font.bold) style.fontWeight = 'bold';
    const color = s.font.colorHex ?? (typeof s.font.color === 'string' && /^#?[0-9a-f]{6,8}$/i.test(s.font.color) ? `#${s.font.color.replace(/^#/, '').slice(-6)}` : null);
    if (color) style.color = color;
  }
  const fill = s?.fill?.patternType === 'solid' ? (s.fill.fgHex ?? (typeof s.fill.fgColor === 'string' && /^#?[0-9a-f]{6,8}$/i.test(s.fill.fgColor) ? `#${s.fill.fgColor.replace(/^#/, '').slice(-6)}` : null)) : null;
  if (fill) style.background = fill;
  if (s?.font?.name) style.fontFamily = s.font.name;
  if (s?.font?.italic) style.fontStyle = 'italic';
  if (s?.font?.underline) style.textDecoration = 'underline';
  const horizontal = s?.alignment?.horizontal;
  style.align = horizontal === 'center' || horizontal === 'centerContinuous' ? 'center' : horizontal === 'right' || (!horizontal && typeof plain.value === 'number') ? 'right' : 'left';
  // Excel aligne le texte en bas par défaut ; seule une feuille dont les styles ont été lus porte cette information.
  if (s?.alignment) style.verticalAlign = s.alignment.vertical === 'top' ? 'top' : s.alignment.vertical === 'center' ? 'center' : 'bottom';
  const indent = Number(s?.alignment?.indent) || 0;
  if (indent > 0 && style.align === 'left') style.paddingLeft = Math.round(indent * 9);
  return style;
}

const BORDER_SIDE_LETTERS = [['top', 't'], ['right', 'r'], ['bottom', 'b'], ['left', 'l']];

/** Bordures d'une cellule ou d'une fusion (lues dans les styles du paquet) → champs de style BERKIOS ; null s'il n'y a aucun trait. */
function borderStyleOf(border) {
  if (!border) return null;
  let sides = ''; let width = 0; let color = null; let lineStyle = null;
  for (const [name, letter] of BORDER_SIDE_LETTERS) {
    const side = border[name];
    if (!side) continue;
    sides += letter; width = Math.max(width, Number(side.width) || 1); color ??= side.color || '#000000'; lineStyle ??= side.css || 'solid';
  }
  return sides ? { borderWidth: width, borderColor: color, borderStyle: lineStyle, borderSides: sides } : null;
}

/** Nature de saisie d'une cellule déverrouillée, d'après son format numérique (date, nombre) ou sa valeur. */
function inputKindOf(plain) {
  const nf = String(plain.nf ?? '');
  if (/d{1,2}[\/.-]m{1,3}[\/.-]y{2,4}|y{4}|d{1,2}\s*m{3,4}/i.test(nf) || plain.value instanceof Date) return 'date';
  if (/^[#0,.\s]+%?$/.test(nf) && /[0#]/.test(nf)) return 'number';
  if (typeof plain.value === 'number') return 'number';
  return 'text';
}
const isPlainWhite = (hex) => !hex || /^#(f{6}|f{3})$/i.test(hex);

/**
 * Feuille « telle qu'importée » : tableau de données à sa plage réelle, puis chaque cellule non vide (ou colorée) à sa
 * position et à sa taille d'origine. Rien n'est ajouté : ni titre, ni formulaire de saisie, ni indicateur déduit.
 * @returns {{ bottom:number, right:number, cells:number }}
 */
function buildManualSheet(b, info, axes, ctx, layout = {}) {
  const sheet = info.sheet;
  const merges = (sheet.merges || []).map(parseRangeBox).filter(Boolean);
  const covered = new Set(); const mergeAt = new Map();
  for (const m of merges) for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) { if (r === m.r1 && c === m.c1) mergeAt.set(`${c},${r}`, m); else covered.add(`${c},${r}`); }
  let bottom = 0; let right = 0; let tableBox = null;
  const grow = (rect) => { bottom = Math.max(bottom, rect.y + rect.height); right = Math.max(right, rect.x + rect.width); };

  if (info.kind === 'table' && info.built) {
    const { model, columns } = info.built;
    const c1 = Math.min(...columns.map((c) => c.col)), c2 = Math.max(...columns.map((c) => c.col));
    const r1 = info.headerRow, r2 = Math.max(info.headerRow, ...info.dataRows);
    tableBox = { c1, c2, r1, r2 };
    const rect = { x: axes.left(c1 - 1), y: axes.top(r1 - 1), width: axes.left(c2) - axes.left(c1 - 1), height: axes.top(r2) - axes.top(r1 - 1) };
    b.add('table', `tableau_${model.id}`, prettify(sheet.name), rect.x, rect.y, Math.max(24, rect.width), Math.max(24, rect.height), {
      tableColumns: columns.map((c) => c.name), tableSearchable: true, tableSortable: true, tableEditable: true,
      // Le composant table BERKIOS est le Treeview éditable natif de l'import Excel :
      // en-têtes, sélection de ligne, tri/recherche et édition des cellules restent liés au classeur.
      tablePresentation: 'treeview', tableSelection: 'row', tableCellEditing: true,
      binding: { modelId: model.id, field: columns[0].name, direction: 'read' },
      excelRange: { sheet: sheet.name, range: `${colName(c1)}${r1}:${colName(c2)}${r2}`, headerRow: r1 },
    });
    grow(rect);
  }

  // Cases occupées (contenu) : sert au débordement du texte sur les cellules vides voisines, comme dans Excel.
  const occupied = new Map();
  const textAt = new Map(); // « col,ligne » → texte d'un libellé (sert à nommer les champs de saisie voisins)
  const blankByAddress = new Map((sheet.blankCells || []).map((blank) => [blank.address, blank]));
  const borderAt = (c, r) => { const address = `${colName(c)}${r}`; return sheet.cells?.[address]?.style?.border ?? blankByAddress.get(address)?.border ?? null; };
  /** Les quatre côtés d'une zone : haut/gauche de sa première cellule, droite/bas de sa dernière (cas des cellules fusionnées). */
  const boxBorder = (box) => {
    const first = borderAt(box.c1, box.r1) ?? {}; const lastCol = borderAt(box.c2, box.r1) ?? {}; const lastRow = borderAt(box.c1, box.r2) ?? {}; const corner = borderAt(box.c2, box.r2) ?? {};
    const out = { top: first.top ?? lastCol.top, left: first.left ?? lastRow.left, right: lastCol.right ?? corner.right, bottom: lastRow.bottom ?? corner.bottom };
    return out;
  };
  const insideTable = (pos) => tableBox && pos.c >= tableBox.c1 && pos.c <= tableBox.c2 && pos.r >= tableBox.r1 && pos.r <= tableBox.r2;
  const cells = [];
  const consider = (address, cell, blank) => {
    const pos = parseAddress(address);
    if (!pos || covered.has(`${pos.c},${pos.r}`) || insideTable(pos)) return;
    const source = cell ?? { style: { font: blank?.font, fill: blank?.fill ? { patternType: 'solid', fgHex: blank.fill } : null, alignment: blank?.alignment }, numberFormat: blank?.numberFormat ?? null };
    const plain = plainCell(source);
    const text = cell ? formatCellText(plain) : '';
    const style = manualCellStyle(source, plain);
    const hasFill = !isPlainWhite(style.background);
    const merge = mergeAt.get(`${pos.c},${pos.r}`);
    const box = merge ?? { c1: pos.c, c2: pos.c, r1: pos.r, r2: pos.r };
    const border = borderStyleOf(boxBorder(box));
    const unlocked = cell?.style?.locked === false || blank?.unlocked === true;
    // Cellule de saisie : déverrouillée ou reconnue comme champ de filtre blanc du bandeau,
    // sans formule. Certains classeurs pilotent ces cellules verrouillées via leurs macros.
    const input = (unlocked || blank?.inputCandidate === true) && !plain.formula
      && (Boolean(border) || blank?.inputCandidate === true || (Boolean(sheet.protected) && (Boolean(text) || hasFill)));
    if (!text && !hasFill && !border && !input) return;
    const rect = { x: axes.left(box.c1 - 1), y: axes.top(box.r1 - 1), width: axes.left(box.c2) - axes.left(box.c1 - 1), height: axes.top(box.r2) - axes.top(box.r1 - 1) };
    if (rect.width <= 0 || rect.height <= 0) return; // colonne ou ligne masquée
    if (text && !input) {
      if (!occupied.has(pos.r)) occupied.set(pos.r, new Set());
      for (let c = box.c1; c <= box.c2; c++) occupied.get(pos.r).add(c);
      textAt.set(`${pos.c},${pos.r}`, text);
    }
    cells.push({ address, pos, box, rect, text, style, border, input, wrap: Boolean(source.style?.alignment?.wrapText), plain });
  };
  for (const [address, cell] of Object.entries(sheet.cells || {})) consider(address, cell, null);
  // Cellules vides à bordures ou déverrouillées (lues dans le paquet) : cases de saisie, filets, cadres.
  for (const blank of sheet.blankCells || []) if (!sheet.cells?.[blank.address]) consider(blank.address, null, blank);
  // Cellules vides simplement colorées : elles dessinent les bandeaux et fonds de l'interface.
  for (const blank of sheet.blankFills || []) {
    const pos = parseAddress(blank.address), end = parseAddress(blank.to || blank.address);
    if (!pos || !end || sheet.cells?.[blank.address] || blankByAddress.has(blank.address) || covered.has(`${pos.c},${pos.r}`) || insideTable(pos)) continue;
    const merge = mergeAt.get(`${pos.c},${pos.r}`);
    const box = merge ?? { c1: pos.c, c2: Math.max(pos.c, end.c), r1: pos.r, r2: pos.r };
    const rect = { x: axes.left(box.c1 - 1), y: axes.top(box.r1 - 1), width: axes.left(box.c2) - axes.left(box.c1 - 1), height: axes.top(box.r2) - axes.top(box.r1 - 1) };
    if (rect.width <= 0 || rect.height <= 0) continue;
    cells.push({ address: blank.address, pos, box, rect, text: '', style: { background: blank.fill, align: 'left' }, border: null, input: false, wrap: false, plain: { value: null, formula: null, nf: null } });
  }
  cells.sort((a, c) => a.pos.r - c.pos.r || a.pos.c - c.pos.c);
  // Libellé d'un champ de saisie : le texte le plus proche à sa gauche (même ligne), sinon au-dessus (même colonne).
  const labelFor = (item) => {
    for (let c = item.box.c1 - 1, steps = 0; c >= 1 && steps < 4; c--, steps++) { const found = textAt.get(`${c},${item.pos.r}`); if (found) return { text: found, sameRow: true }; }
    for (let r = item.box.r1 - 1, steps = 0; r >= 1 && steps < 14; r--, steps++) { const found = textAt.get(`${item.pos.c},${r}`); if (found) return { text: found, sameRow: false }; }
    return { text: '', sameRow: false };
  };
  // Cellules sans texte (fonds, filets, cadres) : on fusionne les suites horizontales identiques (moins de composants, même rendu).
  const emitted = [];
  const horizontalOnly = (border) => !/[lr]/.test(border?.borderSides ?? '');
  const sameLook = (a, c) => JSON.stringify(a.border ?? null) === JSON.stringify(c.border ?? null) && a.style.background === c.style.background;
  let lastFrame = null;
  for (const cell of cells) {
    if (cell.text || cell.input) { emitted.push(cell); lastFrame = null; continue; }
    const same = lastFrame && horizontalOnly(lastFrame.border) && horizontalOnly(cell.border) && lastFrame.box.r1 === cell.box.r1 && lastFrame.box.r2 === cell.box.r2 && sameLook(lastFrame, cell) && lastFrame.box.c2 + 1 === cell.box.c1;
    if (same) { lastFrame.box.c2 = cell.box.c2; lastFrame.rect.width += cell.rect.width; continue; }
    lastFrame = { ...cell, box: { ...cell.box }, rect: { ...cell.rect }, fill: true };
    emitted.push(lastFrame);
  }
  let count = 0; let inputs = 0;
  for (const cell of emitted) {
    if (count >= MAX_MANUAL_CELLS) break;
    let { rect } = cell;
    const fontSize = cell.style.fontSize ?? 15;
    if (cell.input) {
      const found = labelFor(cell); const placeholder = found.sameRow ? '' : found.text; // libellé déjà visible à gauche : pas de doublon
      const style = { ...cell.style, background: isPlainWhite(cell.style.background) ? '#ffffff' : cell.style.background, radius: 0, ...(cell.border ?? { borderWidth: 1, borderColor: '#94a3b8', borderStyle: 'solid', borderSides: 'trbl' }) };
      const name = found.text ? `saisie_${sanitizeId(found.text, 'champ')}` : `saisie_${cell.address.toLowerCase()}`;
      b.add('input', name, placeholder, rect.x, rect.y, rect.width, rect.height, {
        inputKind: inputKindOf(cell.plain), style,
        excelBinding: { address: cell.address.toUpperCase(), worksheet: sheet.name },
        excelCell: { sheet: sheet.name, address: cell.address },
      });
      grow(rect); count++; inputs++;
      continue;
    }
    if (cell.text && !cell.wrap && cell.style.align === 'left' && !mergeAt.has(`${cell.pos.c},${cell.pos.r}`)) {
      // Débordement : le texte s'étend sur les colonnes suivantes tant qu'elles sont vides.
      const needed = cell.text.length * fontSize * 0.55 + 8;
      let extra = 0; let c = cell.box.c2 + 1;
      while (rect.width + extra < needed && c <= cell.box.c2 + 40 && !occupied.get(cell.pos.r)?.has(c)) { extra += axes.colWidth(c - 1); c++; }
      if (extra) rect = { ...rect, width: rect.width + extra };
    }
    const style = { ...cell.style, ...(cell.style.background ? {} : { background: 'transparent' }), ...(cell.border ?? {}) };
    b.add('label', cell.fill ? (cell.border ? `cadre_${cell.pos.r}_${cell.pos.c}` : `fond_${cell.pos.r}_${cell.pos.c}`) : `cellule_${cell.address.toLowerCase()}`, cell.text, rect.x, rect.y, rect.width, rect.height, {
      style, excelCell: { sheet: sheet.name, address: cell.address, ...(cell.plain.formula ? { formula: cell.plain.formula } : {}), ...(cell.wrap ? { wrapText: true } : {}) },
    });
    grow(rect); count++;
  }
  if (inputs) ctx.diagnostics.push({ code: 'MANUAL_INPUT_FIELDS', severity: 'info', sheet: sheet.name, message: `Feuille « ${sheet.name} » : ${inputs} cellule(s) déverrouillée(s) à cadre converties en champs de saisie liés à leur cellule.` });
  // Colonnes et lignes entières colorées (styles de colonne / de ligne) : fonds et bandeaux d'en-tête, posés SOUS les
  // autres composants. Priorité d'Excel : cellule > ligne > colonne.
  const usedMaxCol = Math.max(1, ...Object.keys(sheet.cells || {}).map((a) => parseAddress(a)?.c ?? 1), ...(sheet.blankFills || []).map((f) => parseAddress(f.address)?.c ?? 1));
  const bandWidth = Math.max(layout.width || 0, right, axes.left(usedMaxCol));
  const bandHeight = Math.max(layout.height || 0, bottom);
  const bandWidgets = [];
  for (const band of [...(sheet.colBands || [])].sort((a, c) => a.min - c.min)) {
    const last = Math.max(band.min, Math.min(band.max, Math.max(usedMaxCol, Math.ceil((layout.width || 0) > 0 ? 1 : 1))));
    const lastCol = band.max >= 16384 ? Math.max(band.min, usedMaxCol) : last;
    const x = axes.left(band.min - 1), width = axes.left(lastCol) - x;
    if (width > 0 && bandHeight > 0) bandWidgets.push(b.add('label', `fond_colonne_${band.min}_${lastCol}`, '', x, 0, width, bandHeight, { style: { background: band.fill, color: '#000000', align: 'left' } }));
  }
  const bandRows = [...(sheet.rowBands || [])].sort((a, c) => a.row - c.row);
  for (let i = 0; i < bandRows.length;) {
    let j = i; while (j + 1 < bandRows.length && bandRows[j + 1].row === bandRows[j].row + 1 && bandRows[j + 1].fill === bandRows[i].fill) j++;
    const y = axes.top(bandRows[i].row - 1), height = axes.top(bandRows[j].row) - y;
    if (height > 0 && bandWidth > 0) bandWidgets.push(b.add('label', `bandeau_${bandRows[i].row}_${bandRows[j].row}`, '', 0, y, bandWidth, height, { style: { background: bandRows[i].fill, color: '#000000', align: 'left' } }));
    if (height > 0) bottom = Math.max(bottom, y + height);
    i = j + 1;
  }
  if (bandWidgets.length) { const taken = b.widgets.splice(b.widgets.length - bandWidgets.length, bandWidgets.length); b.widgets.unshift(...taken); right = Math.max(right, bandWidth); }
  if (emitted.length > count) ctx.diagnostics.push({ code: 'MANUAL_CELLS_TRUNCATED', severity: 'warning', sheet: sheet.name, message: `Feuille « ${sheet.name} » : ${emitted.length} zones de cellules, seules les ${MAX_MANUAL_CELLS} premières sont reproduites en mode manuel.` });
  return { bottom, right, cells: count };
}

/* ------------------------------------------------------------------ UserForms (.frm) */

const USERFORM_WIDGETS = { TextBox: 'input', ComboBox: 'dropdown', ListBox: 'select', CheckBox: 'checkbox', OptionButton: 'radio', CommandButton: 'button', Label: 'label', Frame: 'panel' };

const CONTROL_PREFIX = /^(txt|cbo|cmb|cb|chk|opt|lst|lbl|mtx|tb|frm|fra)(?=[A-Z_])/;
const snake = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2');
const widgetName = (name) => sanitizeId(snake(name), 'composant');

/**
 * Traduit, dans l'ordre, les instructions VBA reconnues d'un gestionnaire `xxx_Click` :
 *   Unload Me / Me.Hide  → close-interface        frmX.Show → open-interface
 *   écriture dans Sheets("S") d'une feuille convertie en modèle → data-create (champs appariés par nom de contrôle)
 * Tout le reste est laissé en diagnostic : aucune instruction VBA n'est exécutée.
 */
function translateHandler(body, form, formIdByName, modelsBySheet, ctx) {
  const actions = []; const unhandled = []; let wrote = false;
  const worksheetAliases = new Map();
  for (const statement of body.split('\n')) {
    const alias = /\bSet\s+(\w+)\s*=\s*(?:ThisWorkbook\.)?(?:Worksheets|Sheets)\(\s*\"([^\"]+)\"\s*\)/i.exec(statement);
    if (alias) worksheetAliases.set(alias[1].toLowerCase(), alias[2]);
  }
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith("'")) continue;
    if (/\bUnload\s+Me\b|\bMe\.Hide\b/i.test(line)) { if (!actions.some((action) => action.type === 'open-interface')) actions.push({ type: 'close-interface' }); continue; }
    const show = /\b(\w+)\.Show\b/i.exec(line);
    if (show && formIdByName.has(show[1].toLowerCase())) { actions.push({ type: 'open-interface', targetInterfaceId: formIdByName.get(show[1].toLowerCase()) }); continue; }
    const activate = /(?:Worksheets|Sheets)\(\s*\"([^\"]+)\"\s*\)\.Activate/i.exec(line);
    if (activate && formIdByName.has(activate[1].toLowerCase())) { actions.push({ type: 'open-interface', targetInterfaceId: formIdByName.get(activate[1].toLowerCase()) }); continue; }
    const sheetRef = /(?:Sheets|Worksheets)\(\s*"([^"]+)"\s*\)/i.exec(line);
    const aliasRef = /\b(\w+)\.(?:Cells|Range)\b/i.exec(line);
    const sheetName = sheetRef?.[1] ?? (aliasRef ? worksheetAliases.get(aliasRef[1].toLowerCase()) : undefined);
    const target = sheetName && modelsBySheet.get(sheetName);
    if (target && /\b(Cells|Range)\b/i.test(line) && /=/.test(line)) {
      if (!wrote) {
        const values = {};
        // Priorité à la colonne réellement écrite par VBA : les noms des contrôles ne correspondent pas toujours aux en-têtes.
        for (const statement of body.split('\n')) {
          const assignment = /(?:Cells|Range)\s*\(\s*[^,]+,\s*(\d+)\s*\)\s*\.Value\s*=\s*(.+)$/i.exec(statement.trim());
          if (!assignment) continue;
          const columnField = target.model.fields[Number(assignment[1]) - 1];
          const rhs = assignment[2];
          const control = /\b([A-Za-z_]\w*)\.Value\b/i.exec(rhs);
          if (columnField && /\bNomEleve\s*\(/i.test(rhs)) values[columnField.name] = '{{__eleve_nom}}';
          else if (control) {
            const sourceControl = form.controls.find((c) => c.name.toLowerCase() === control[1].toLowerCase());
            if (sourceControl) {
              const inferredName = sanitizeId(snake(sourceControl.name.replace(CONTROL_PREFIX, '')));
              const field = target.model.fields.find((f) => f.name === inferredName) || columnField;
              if (field) values[field.name] = `{{${widgetName(sourceControl.name)}}}`;
            }
          } else if (columnField && /^\s*Date\s*$/i.test(rhs)) values[columnField.name] = '{{__date_aujourdhui}}';
          else if (columnField && /\bCells\s*\(\s*f\.Row\s*,\s*7\s*\)/i.test(rhs)) values[columnField.name] = '{{__eleve_classe}}';
          else if (columnField && /^\s*ref\s*$/i.test(rhs) && /\bref\s*=\s*"REC-"\s*&\s*Format\(Now/i.test(body)) values[columnField.name] = '{{__reference_recu}}';
          else if (columnField && /^\s*".*"\s*$/.test(rhs)) values[columnField.name] = rhs.trim().slice(1, -1);
        }
        if (!Object.keys(values).length) {
          for (const c of form.controls) {
            const field = sanitizeId(snake(c.name.replace(CONTROL_PREFIX, '')));
            if (target.model.fields.some((f) => f.name === field)) values[field] = `{{${widgetName(c.name)}}}`;
          }
        }
        if (Object.keys(values).length) {
          actions.push({ type: 'data-create', modelId: target.model.id, values });
          ctx.diagnostics.push({ code: 'USERFORM_DATA_WRITE_INFERRED', form: form.name, message: `${form.name} : écriture VBA traduite en création dans « ${target.model.id} » (${Object.keys(values).length} champ(s) déduits des colonnes). Vérifier les validations, calculs et références métier.` });
        } else unhandled.push(line);
        wrote = true;
      }
      continue;
    }
    unhandled.push(line);
  }
  return { actions, unhandled };
}

function buildUserForm(form, id, formIdByName, modelsBySheet, ctx) {
  const b = new Builder(id);
  for (const c of form.controls) {
    const type = USERFORM_WIDGETS[c.type];
    if (!type) { ctx.diagnostics.push({ code: 'USERFORM_CONTROL_UNSUPPORTED', form: form.name, control: c.name, message: `Contrôle ${c.type} « ${c.name} » non converti (type non pris en charge).` }); continue; }
    const extra = {};
    if (type === 'button') {
      const body = form.handlers?.[`${c.name.toLowerCase()}_click`];
      if (body !== undefined) {
        const { actions, unhandled } = translateHandler(body, form, formIdByName, modelsBySheet, ctx);
        if (actions.length) extra.events = [{ event: 'click', actions }];
        if (unhandled.length) ctx.diagnostics.push({ code: 'USERFORM_HANDLER_REVIEW', form: form.name, control: c.name, message: `${c.name}_Click : ${unhandled.length} instruction(s) VBA non converties (à réécrire ou à valider).` });
      }
      extra.style = { background: '#e2e8f0', color: '#1e293b', radius: 6, align: 'center' };
    }
    if (type === 'input') extra.inputKind = c.design?.passwordChar ? 'password' : 'text';
    if (c.maxLength != null) extra.maxLength = c.maxLength;
    if (c.multiLine != null) extra.multiLine = c.multiLine;
    if (c.enabled != null) extra.enabled = c.enabled;
    if (c.visible != null) extra.visible = c.visible;
    if (c.value != null) extra.value = c.value;
    // Thème d'origine (couleurs, police, bordure, transparence) quand le designer binaire a été décodé.
    if (c.design?.style) extra.style = { ...(extra.style ?? {}), ...c.design.style };
    // Les zones de texte et étiquettes n'ont pas de tailles minimales artificielles : on garde celles du formulaire.
    b.add(type, widgetName(c.name), c.caption ?? '', c.x, c.y, Math.max(c.design ? 4 : 24, c.width), Math.max(c.design ? 4 : 24, c.height), extra);
  }
  const theme = form.theme;
  const canvas = { width: Math.max(320, form.width), height: Math.max(240, form.height), background: theme?.backColor ?? '#ffffff' };
  if (theme?.picture?.dataUri) Object.assign(canvas, { backgroundImage: theme.picture.dataUri, backgroundSize: theme.picture.sizeMode, backgroundPosition: theme.picture.alignment, backgroundRepeat: theme.picture.tiling ? 'repeat' : 'no-repeat' });
  return {
    id, name: form.caption || form.name, kind: 'modal',
    canvas,
    widgets: b.widgets, layout: { mode: 'absolute' },
  };
}

/* ------------------------------------------------------------------ point d'entrée */

/**
 * @param {{ sheets: Array<{name:string, range?:string, cells:Record<string,any>, state?:string, merges?:string[]}>, userForms?: Array<object>,
 *           navigation?: 'auto'|'manual', layouts?: Record<string, { axes?: { left:(c:number)=>number, top:(r:number)=>number, colWidth:(c:number)=>number, rowHeight:(r:number)=>number }, reservedTop?: number }> }} input
 * @returns {{ interfaces:object[], dataModels:object[], dataRelations:object[], mainInterfaceId:string|null, kpiMappings:object[], assumptions:object[], diagnostics:object[], sheetInterfaces:object[] }}
 */
export function generateInterfaces({ sheets = [], userForms = [], navigation = 'auto', layouts = {} } = {}) {
  const manual = String(navigation).toLowerCase() === 'manual';
  const ctx = { diagnostics: [], assumptions: [], kpiMappings: [] };
  const evidence = collectCriteriaEvidence(sheets);
  const infos = sheets.map(analyzeSheet);

  const built = [];
  const modelsBySheet = new Map();
  for (const info of infos.filter((i) => i.kind === 'table')) {
    const m = buildModel(info, evidence, ctx);
    m.headerRow = info.headerRow;
    built.push(m); modelsBySheet.set(info.sheet.name, m); info.built = m;
  }
  const dataRelations = buildRelations(built);

  const usedIds = new Set(); const usedNames = new Set();
  const specs = [];
  const uniqueName = (base) => { let n = base; let i = 2; while (usedNames.has(n.toLowerCase())) n = `${base} ${i++}`; usedNames.add(n.toLowerCase()); return n; };
  for (const info of infos) {
    // Une feuille sans valeur mais avec des dessins ou des fonds colorés (page d'accueil à boutons) reste une interface.
    const decorated = Boolean(layouts?.[info.sheet.name]?.hasDrawings || info.sheet.blankFills?.length || info.sheet.blankCells?.length || info.sheet.rowBands?.length || info.sheet.colBands?.length);
    if (info.kind === 'empty' && decorated) info.kind = 'canvas';
    if (info.kind === 'empty') { ctx.diagnostics.push({ code: 'SHEET_EMPTY', sheet: info.sheet.name, message: `Feuille « ${info.sheet.name} » vide : aucune interface créée.` }); continue; }
    let id = `if_${sanitizeId(info.sheet.name, 'feuille')}`; while (usedIds.has(id)) id += '_2'; usedIds.add(id);
    const hidden = info.sheet.state && info.sheet.state !== 'visible';
    specs.push({ id, key: sanitizeId(info.sheet.name), label: uniqueName(prettify(info.sheet.name)), info, hidden: Boolean(hidden), kind: 'page' });
  }
  const formIdByName = new Map();
  for (const spec of specs.filter((item) => item.info)) formIdByName.set(String(spec.info.sheet.name).toLowerCase(), spec.id);
  for (const form of userForms) {
    let id = `if_${sanitizeId(form.name, 'formulaire')}`; while (usedIds.has(id)) id += '_2'; usedIds.add(id);
    formIdByName.set(String(form.name).toLowerCase(), id);
    specs.push({ id, key: sanitizeId(form.name), label: uniqueName(form.caption || prettify(form.name)), form, hidden: false, kind: 'modal' });
  }
  const nav = specs.filter((s) => !s.hidden).map((s) => ({ id: s.id, key: s.key, label: s.label }));

  const interfaces = []; const sheetInterfaces = [];
  for (const spec of specs) {
    if (spec.form) {
      const iface = buildUserForm(spec.form, spec.id, formIdByName, modelsBySheet, ctx);
      iface.name = spec.label;
      iface.sourceForm = spec.form.name; // nom VBA du UserForm : sert à relier ses événements aux composants
      interfaces.push(iface);
      sheetInterfaces.push({ source: `UserForm ${spec.form.name}`, kind: 'userform', interface: spec.id, name: spec.label });
      continue;
    }
    const info = spec.info;
    const b = new Builder(spec.id);
    const layout = layouts?.[info.sheet.name] ?? {};
    if (manual) {
      // Mode manuel : pas de barre latérale, pas de contenu injecté. La feuille garde ses positions d'origine.
      const axes = layout.axes ?? { left: (c) => c * 64, top: (r) => r * 20, colWidth: () => 64, rowHeight: () => 20 };
      const placed = buildManualSheet(b, info, axes, ctx, layout);
      const canvasHeight = Math.max(MIN_CANVAS_H, Math.ceil(placed.bottom + 32));
      interfaces.push({ id: spec.id, name: spec.label, kind: 'page', canvas: { width: Math.max(CANVAS_W, Math.ceil(placed.right + 32)), height: canvasHeight, background: '#ffffff' }, widgets: b.widgets, layout: { mode: 'absolute' }, navigation: { mode: 'manual' } });
      sheetInterfaces.push({ source: `Feuille ${info.sheet.name}`, kind: info.kind, interface: spec.id, name: spec.label, layout: 'manual', ...(info.built ? { model: info.built.model.id } : {}) });
      continue;
    }
    const navLayout = addNav(b, nav, spec.id);
    // Sous les dessins de la feuille (boutons, titres) : le contenu généré ne doit pas les recouvrir.
    const contentTop = layout.reservedTop ? Math.max(navLayout.top, Math.ceil(layout.reservedTop) + 16) : navLayout.top;
    const contentBuilder = new Builder(spec.id);
    let bottom;
    if (info.kind === 'text') bottom = buildText(contentBuilder, info, contentTop);
    else if (info.kind === 'dashboard') bottom = buildDashboard(contentBuilder, info, contentTop, ctx, modelsBySheet);
    else if (info.kind === 'table') bottom = buildTable(contentBuilder, info, info.built, contentTop);
    else if (info.kind === 'report') bottom = buildReport(contentBuilder, info, built, contentTop, ctx);
    else if (info.kind === 'canvas') bottom = contentTop;
    else bottom = buildReadOnlyTable(contentBuilder, info, contentTop);
    for (const widget of contentBuilder.widgets) {
      widget.x = navLayout.left + Math.round(widget.x * 0.78);
      widget.width = Math.max(24, Math.round(widget.width * 0.78));
    }
    b.widgets.push(...contentBuilder.widgets);
    const canvasHeight = Math.max(MIN_CANVAS_H, Math.ceil(bottom + 32), navLayout.bottom);
    const sidebar = b.widgets.find((widget) => widget.name === 'menu_lateral'); if (sidebar) sidebar.height = canvasHeight;
    interfaces.push({ id: spec.id, name: spec.label, kind: 'page', canvas: { width: CANVAS_W, height: canvasHeight, background: BACKGROUND }, widgets: b.widgets, layout: { mode: 'absolute' }, navigation: { mode: 'auto' } });
    sheetInterfaces.push({ source: `Feuille ${info.sheet.name}`, kind: info.kind, interface: spec.id, name: spec.label, ...(info.built ? { model: info.built.model.id } : {}) });
  }
  const firstPage = specs.find((s) => !s.hidden && !s.form);
  return {
    interfaces, dataModels: built.map((m) => m.model), dataRelations,
    mainInterfaceId: firstPage?.id ?? interfaces[0]?.id ?? null,
    kpiMappings: ctx.kpiMappings, assumptions: ctx.assumptions, diagnostics: ctx.diagnostics, sheetInterfaces,
    navigation: { mode: manual ? 'manual' : 'auto' },
  };
}
