// BERKIOS GRAPHIC v0.7.307 — composant « DataTable » (tableau de données moderne, rempli par le code).
//
// Module pur : sans DOM, sans eval. Il contient
//   • le modèle de données (colonnes typées, lignes identifiées, tri, recherche, filtres, pagination, sélection, agrégats) ;
//   • les opérations appelées par les commandes BERKIOS CODE « dt-* » (voir runDataTableOp) ;
//   • le rendu HTML (renderDataTable) : les événements sont branchés par le Studio (aperçu) via les attributs data-dt-*.
//
// Convention : toutes les valeurs affichées sont échappées ; les nombres et les dates sont formatés selon la langue (fr-FR par défaut).

export class DataTableError extends Error {}
const fail = (message: string): never => { throw new DataTableError(message); };

// ───────────────────────────── types ─────────────────────────────
export type DtColumnType = "text" | "number" | "currency" | "percent" | "date" | "boolean" | "badge" | "progress";
export type DtDensity = "compact" | "normal" | "comfortable";
export type DtSelectionMode = "none" | "single" | "multiple";
export type DtAggregate = "sum" | "avg" | "min" | "max" | "count";
export type DtBadgeColor = "green" | "amber" | "red" | "blue" | "violet" | "gray";

export interface DtColumn {
  key: string;
  label: string;
  type: DtColumnType;
  align?: "left" | "center" | "right";
  /** Largeur en pixels (facultative ; sinon la colonne se répartit l'espace). */
  width?: number;
  sortable?: boolean;
  /** Nombre de décimales (number, currency, percent). */
  decimals?: number;
  /** Code devise ISO 4217 (currency) : EUR, USD, XOF, CDF… */
  currency?: string;
  /** Couleur d'un badge selon la valeur : { "Payé": "green" }. Sans entrée, la couleur est choisie automatiquement. */
  badges?: Record<string, DtBadgeColor>;
  hidden?: boolean;
  /** Colonne non modifiable à la souris même si l'édition est activée (le code peut toujours la modifier). */
  readonly?: boolean;
}
export interface DtRecord { id: string; values: Record<string, unknown> }
export interface DtOptions {
  striped: boolean;
  hoverable: boolean;
  density: DtDensity;
  selection: DtSelectionMode;
  searchable: boolean;
  /** Lignes par page ; 0 = tout afficher. */
  pageSize: number;
  stickyHeader: boolean;
  emptyText: string;
  locale: string;
  /** Numéro de ligne affiché dans la première colonne. */
  rowNumbers: boolean;
  /** Édition des cellules à la souris et au clavier (double-clic, F2) ; les cases booléennes se cochent d'un clic. */
  editable: boolean;
  /** Largeur des colonnes ajustable en glissant le bord de l'en-tête. */
  resizable: boolean;
}
export interface DtView { rows: DtRecord[]; total: number; filtered: number; page: number; pageCount: number; from: number; to: number }

export const DEFAULT_OPTIONS: DtOptions = {
  striped: true, hoverable: true, density: "normal", selection: "none", searchable: true, pageSize: 10, stickyHeader: true,
  emptyText: "Aucune donnée à afficher.", locale: "fr-FR", rowNumbers: false, editable: false, resizable: true,
};
export const MAX_ROWS = 100000;
export const MAX_COLUMNS = 100;
export const PAGE_SIZES = [5, 10, 25, 50, 100];

// ───────────────────────────── vocabulaire (français + anglais) ─────────────────────────────
const TYPE_WORDS: Record<string, DtColumnType> = {
  texte: "text", text: "text", string: "text",
  nombre: "number", number: "number", entier: "number", decimal: "number", "décimal": "number", int: "number", float: "number",
  monnaie: "currency", devise: "currency", currency: "currency", montant: "currency", prix: "currency",
  pourcentage: "percent", pourcent: "percent", percent: "percent", "%": "percent",
  date: "date", jour: "date",
  booleen: "boolean", "booléen": "boolean", boolean: "boolean", bool: "boolean", "vrai-faux": "boolean", case: "boolean",
  badge: "badge", etiquette: "badge", "étiquette": "badge", statut: "badge", status: "badge",
  progression: "progress", progress: "progress", barre: "progress",
};
const COLOR_WORDS: Record<string, DtBadgeColor> = {
  vert: "green", green: "green", orange: "amber", ambre: "amber", amber: "amber", jaune: "amber", yellow: "amber",
  rouge: "red", red: "red", bleu: "blue", blue: "blue", violet: "violet", purple: "violet", gris: "gray", gray: "gray", grey: "gray",
};
const TRUE_WORDS = new Set(["true", "vrai", "oui", "yes", "1", "on", "x", "✓", "✔"]);
const FALSE_WORDS = new Set(["false", "faux", "non", "no", "0", "off", ""]);
const norm = (s: unknown): string => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr").trim();

export function parseType(word: string): DtColumnType {
  return TYPE_WORDS[norm(word)] ?? fail(`Type de colonne inconnu : « ${word.trim()} ». Types : texte, nombre, monnaie, pourcentage, date, booleen, badge, progression.`);
}
export function parseBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const w = norm(value);
  if (TRUE_WORDS.has(w)) return true;
  if (FALSE_WORDS.has(w)) return false;
  return null;
}
/** Nombre depuis un texte « 1 234,5 » / « 1234.5 » / « 12 % » ; NaN si impossible. */
export function parseNumeric(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const t = String(value ?? "").replace(/[\s  ]/g, "").replace(/%$/, "").replace(",", ".");
  return t === "" ? NaN : Number(t);
}
/** Date locale AAAA-MM-JJ[ HH:mm] ou JJ/MM/AAAA → millisecondes ; NaN si impossible. */
export function parseDateValue(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const t = String(value ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)).getTime();
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();
  return NaN;
}

const prettify = (key: string): string => {
  const t = key.replace(/[_-]+/g, " ").replace(/([a-zà-ÿ])([A-Z])/g, "$1 $2").trim();
  return t ? t[0].toLocaleUpperCase("fr") + t.slice(1) : key;
};
const KEY_RE = /^[\p{L}_][\p{L}\p{N}_-]*$/u;
const safeKey = (raw: string): string => {
  const k = raw.trim();
  if (!k) return fail("Une colonne doit avoir un nom.");
  if (k === "__proto__" || k === "constructor" || k === "prototype") return fail(`Nom de colonne interdit : « ${k} ».`);
  return KEY_RE.test(k) ? k : fail(`Nom de colonne invalide : « ${k} » (lettres, chiffres, _ et - ; commence par une lettre).`);
};

/**
 * Colonnes depuis un texte « cle:Libellé:type:option, … » (une colonne par virgule ou par ligne) ou un tableau JSON.
 *   ref:Référence, produit:Produit, prix:Prix:monnaie:EUR, stock:Stock:nombre:0, etat:Statut:badge, dispo:Dispo:booleen
 * Option : devise (monnaie) ou nombre de décimales (nombre, pourcentage, monnaie : « prix:Prix:monnaie:EUR:0 »).
 * Préfixe « > » / « < » / « = » sur le libellé : alignement à droite / gauche / centré (« >Stock »).
 */
export function parseColumns(input: string | unknown[]): DtColumn[] {
  let raw: unknown[];
  if (Array.isArray(input)) raw = input;
  else {
    const text = String(input ?? "").trim();
    if (text === "") return [];
    if (text.startsWith("[")) { try { raw = JSON.parse(text) as unknown[]; } catch { return fail("Colonnes : JSON invalide."); } if (!Array.isArray(raw)) return fail("Colonnes : un tableau JSON est attendu."); }
    else raw = text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  }
  if (raw.length > MAX_COLUMNS) fail(`Trop de colonnes (${MAX_COLUMNS} au plus).`);
  const seen = new Set<string>();
  return raw.map((entry): DtColumn => {
    let col: DtColumn;
    if (typeof entry === "string") {
      const [k, l, t, o1, o2] = entry.split(":").map((s) => s.trim());
      const key = safeKey(k);
      let label = l || prettify(key), align: DtColumn["align"];
      if (/^[<>=]/.test(label)) { align = label[0] === ">" ? "right" : label[0] === "<" ? "left" : "center"; label = label.slice(1).trim() || prettify(key); }
      col = { key, label, type: t ? parseType(t) : "text" };
      if (align) col.align = align;
      if (col.type === "currency") { if (o1 && /^[A-Za-z]{3}$/.test(o1)) col.currency = o1.toUpperCase(); else if (o1 && /^\d+$/.test(o1)) col.decimals = +o1; if (o2 && /^\d+$/.test(o2)) col.decimals = +o2; }
      else if ((col.type === "number" || col.type === "percent") && o1 && /^\d+$/.test(o1)) col.decimals = +o1;
    } else if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      const key = safeKey(String(e.key ?? e.cle ?? e.name ?? e.nom ?? ""));
      col = { key, label: String(e.label ?? e.libelle ?? e["libellé"] ?? prettify(key)), type: e.type === undefined ? "text" : parseType(String(e.type)) };
      const align = norm(e.align ?? e.alignement);
      if (["left", "gauche"].includes(align)) col.align = "left"; else if (["right", "droite"].includes(align)) col.align = "right"; else if (["center", "centre"].includes(align)) col.align = "center";
      const width = Number(e.width ?? e.largeur); if (Number.isFinite(width) && width >= 40 && width <= 1200) col.width = Math.round(width);
      if (e.sortable === false || e.triable === false) col.sortable = false;
      const dec = Number(e.decimals ?? e.decimales ?? e["décimales"]); if (e.decimals !== undefined || e.decimales !== undefined || e["décimales"] !== undefined) { if (Number.isInteger(dec) && dec >= 0 && dec <= 10) col.decimals = dec; }
      const cur = String(e.currency ?? e.devise ?? ""); if (/^[A-Za-z]{3}$/.test(cur)) col.currency = cur.toUpperCase();
      if (e.readonly === true || e.lectureSeule === true || e["lecture-seule"] === true) col.readonly = true;
      if (e.hidden === true || e.masquee === true || e["masquée"] === true) col.hidden = true;
      const badges = e.badges ?? e.couleurs;
      if (badges && typeof badges === "object") {
        col.badges = {};
        for (const [value, color] of Object.entries(badges as Record<string, unknown>)) { const c = COLOR_WORDS[norm(color)]; if (c) col.badges[value] = c; }
      }
    } else return fail("Colonne invalide : un texte « cle:Libellé:type » ou un objet est attendu.");
    if (col.label.length > 80) col.label = col.label.slice(0, 80);
    if (seen.has(col.key)) fail(`Colonne en double : « ${col.key} ».`);
    seen.add(col.key);
    return col;
  });
}

// ───────────────────────────── CSV ─────────────────────────────
/** Lit un texte CSV (guillemets, séparateur « ; » « , » tabulation ou « | » détecté, fins de ligne \n ou \r\n). */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^﻿/, "");
  if (src.trim() === "") return [];
  const first = src.split(/\r?\n/, 1)[0];
  const counts = [";", "\t", "|", ","].map((d) => ({ d, n: first.split(d).length - 1 }));
  const best = counts.reduce((a, b) => (b.n > a.n ? b : a));
  const delim = delimiter ?? (best.n > 0 ? best.d : ",");
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else cell += ch;
  }
  if (quoted) fail("CSV : guillemet non fermé.");
  row.push(cell); if (row.length > 1 || row[0] !== "") rows.push(row);
  if (rows.length > MAX_ROWS + 1) fail(`Trop de lignes (${MAX_ROWS} au plus).`);
  return rows;
}
const csvCell = (value: string, delim: string): string => (/["\r\n]/.test(value) || value.includes(delim) ? `"${value.replace(/"/g, '""')}"` : value);

// ───────────────────────────── tableau ─────────────────────────────
export class DataTable {
  columns: DtColumn[] = [];
  options: DtOptions;
  rows: DtRecord[] = [];
  query = "";
  sort: { key: string; dir: "asc" | "desc" } | null = null;
  filters: Record<string, string> = {};
  page = 0;
  selected = new Set<string>();
  loading = false;
  /** Pied de tableau : agrégat affiché sous chaque colonne. */
  footer: Record<string, DtAggregate> = {};
  lastId = "";
  /** Cellule en cours de modification (rendue comme champ de saisie). */
  editing: { id: string; key: string } | null = null;
  /** Dernière modification de cellule faite à la souris ou au clavier : lue par le code avec dt-derniere-modification. */
  lastEdit: { id: string; column: string; value: unknown; previous: unknown } | null = null;
  /** Message d'erreur de configuration (colonnes ou données initiales invalides), affiché au-dessus du tableau. */
  notice = "";
  private counter = 0;
  /** Incrémenté à chaque modification des données ou de la vue (sert à détecter un changement). */
  revision = 0;

  constructor(options: Partial<DtOptions> = {}) { this.options = { ...DEFAULT_OPTIONS, ...options }; }

  // ── colonnes ──
  setColumns(input: string | unknown[]): void {
    this.columns = parseColumns(input);
    this.sort = null; this.filters = {}; this.footer = {}; this.page = 0;
    this.rows = this.rows.map((r) => ({ id: r.id, values: this.coerceRecord(r.values) }));
    this.touch();
  }
  column(key: string): DtColumn {
    const k = norm(key);
    const byKey = this.columns.find((c) => norm(c.key) === k) ?? this.columns.find((c) => norm(c.label) === k);
    if (byKey) return byKey;
    if (/^\d+$/.test(key.trim())) { const c = this.columns[+key.trim() - 1]; if (c) return c; }
    return fail(`Colonne introuvable : « ${key.trim()} ». Colonnes : ${this.columns.map((c) => c.key).join(", ") || "(aucune — utilisez dt-colonnes)"}.`);
  }
  private touch(): void { this.revision++; }

  // ── valeurs ──
  coerce(col: DtColumn, value: unknown): unknown {
    if (value === null || value === undefined) return null;
    switch (col.type) {
      case "number": case "currency": case "percent": case "progress": {
        if (typeof value === "string" && value.trim() === "") return null;
        const n = parseNumeric(value); return Number.isFinite(n) ? n : fail(`« ${String(value)} » n'est pas un nombre (colonne ${col.key}).`);
      }
      case "boolean": { const b = parseBoolean(value); return b === null ? fail(`« ${String(value)} » n'est pas un booléen (colonne ${col.key}) : vrai/faux, oui/non.`) : b; }
      case "date": {
        if (typeof value === "string" && value.trim() === "") return null;
        const ms = parseDateValue(value); if (!Number.isFinite(ms)) return fail(`« ${String(value)} » n'est pas une date (colonne ${col.key}) : AAAA-MM-JJ ou JJ/MM/AAAA.`);
        const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
      default: return typeof value === "object" ? JSON.stringify(value) : String(value);
    }
  }
  private coerceRecord(values: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const col of this.columns) out[col.key] = this.coerce(col, values[col.key]);
    return out;
  }
  private newId(wanted?: unknown): string {
    if (wanted !== undefined && wanted !== null && String(wanted).trim() !== "") {
      const id = String(wanted).trim();
      return this.rows.some((r) => r.id === id) ? fail(`Identifiant déjà utilisé : « ${id} ».`) : id;
    }
    let id: string; do { id = `r${++this.counter}`; } while (this.rows.some((r) => r.id === id));
    return id;
  }
  /** Colonnes déduites des clés des lignes quand aucune colonne n'a été définie. */
  private inferColumns(sample: Record<string, unknown>[]): void {
    const keys: string[] = [];
    for (const r of sample.slice(0, 50)) for (const k of Object.keys(r)) if (k !== "id" && k !== "__id" && !keys.includes(k)) keys.push(k);
    this.columns = keys.slice(0, MAX_COLUMNS).map((k) => {
      const vals = sample.map((r) => r[k]).filter((v) => v !== null && v !== undefined && v !== "");
      let type: DtColumnType = "text";
      if (vals.length && vals.every((v) => typeof v === "number" || (typeof v === "string" && Number.isFinite(parseNumeric(v)) && /^[-+]?[\d\s.,]+$/.test(v)))) type = "number";
      else if (vals.length && vals.every((v) => typeof v === "boolean")) type = "boolean";
      else if (vals.length && vals.every((v) => typeof v === "string" && Number.isFinite(parseDateValue(v)))) type = "date";
      return { key: safeKey(k.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^[^\p{L}_]+/u, "") || "col"), label: prettify(k), type };
    });
  }

  // ── remplissage ──
  /** Remplace les données : tableau JSON d'objets, tableau JSON de tableaux (dans l'ordre des colonnes) ou tableau JS équivalent. */
  setRows(input: string | unknown[]): number {
    let data: unknown;
    if (typeof input === "string") {
      const t = input.trim();
      if (t === "") data = [];
      else { try { data = JSON.parse(t); } catch { return fail("Données : JSON invalide (attendu : [ {\"colonne\": valeur}, … ] ou [ [valeur, …], … ])."); } }
    } else data = input;
    if (!Array.isArray(data)) return fail("Données : un tableau JSON est attendu.");
    if (data.length > MAX_ROWS) fail(`Trop de lignes (${MAX_ROWS} au plus).`);
    const objects = data.map((r, i) => {
      if (Array.isArray(r)) {
        if (!this.columns.length) fail(`Ligne ${i + 1} : définissez d'abord les colonnes (dt-colonnes) pour remplir avec des listes.`);
        return Object.fromEntries(this.columns.map((c, j) => [c.key, r[j]])) as Record<string, unknown>;
      }
      return r && typeof r === "object" ? (r as Record<string, unknown>) : fail(`Ligne ${i + 1} : un objet ou une liste est attendu.`);
    });
    if (!this.columns.length && objects.length) this.inferColumns(objects);
    return this.replaceRows(objects);
  }
  /** Remplace les données depuis un texte CSV ; si aucune colonne n'existe, la première ligne les nomme (entête obligatoire). */
  setCsv(text: string, header = true): number {
    const table = parseCsv(text);
    if (!table.length) return this.replaceRows([]);
    let body = table;
    if (!this.columns.length) {
      if (!header) fail("CSV : définissez les colonnes (dt-colonnes) ou fournissez une ligne d'entête.");
      this.columns = parseColumns(table[0].map((h) => `${safeKey(h.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^[^\p{L}_]+/u, "") || "col")}:${h.trim().replace(/[:,]/g, " ")}`));
      body = table.slice(1);
      // types déduits des valeurs
      const objs = body.map((r) => Object.fromEntries(this.columns.map((c, j) => [c.key, r[j] ?? ""])));
      const inferred = (() => { const m = new DataTable(); m.inferColumns(objs); return m.columns; })();
      this.columns.forEach((c, i) => { if (inferred[i]) c.type = inferred[i].type; });
    } else if (header) body = table.slice(1);
    return this.replaceRows(body.map((r) => Object.fromEntries(this.columns.map((c, j) => [c.key, r[j] ?? ""]))));
  }
  private replaceRows(objects: Record<string, unknown>[]): number {
    const built: DtRecord[] = []; const ids = new Set<string>(); let counter = 0;
    for (const o of objects) {
      let id = o.id ?? o.__id;
      if (id === undefined || id === null || String(id).trim() === "") { do { id = `r${++counter}`; } while (ids.has(String(id))); }
      const sid = String(id).trim();
      if (ids.has(sid)) fail(`Identifiant en double : « ${sid} ».`);
      ids.add(sid);
      built.push({ id: sid, values: this.coerceRecord(o) });
    }
    this.rows = built; this.counter = counter; this.selected.clear(); this.page = 0; this.lastId = built.length ? built[built.length - 1].id : ""; this.loading = false;
    this.touch(); return built.length;
  }
  /** Ajoute une ligne : valeurs dans l'ordre des colonnes, ou objet { colonne: valeur }. Retourne l'identifiant. */
  addRow(input: unknown[] | Record<string, unknown>): string {
    if (!this.columns.length) fail("Définissez d'abord les colonnes (dt-colonnes).");
    if (this.rows.length >= MAX_ROWS) fail(`Trop de lignes (${MAX_ROWS} au plus).`);
    const obj = Array.isArray(input) ? Object.fromEntries(this.columns.map((c, i) => [c.key, input[i]])) : input;
    if (Array.isArray(input) && input.length > this.columns.length) fail(`Trop de valeurs : ${input.length} pour ${this.columns.length} colonnes.`);
    const id = this.newId((obj as Record<string, unknown>).id);
    this.rows.push({ id, values: this.coerceRecord(obj as Record<string, unknown>) });
    this.lastId = id; this.touch(); return id;
  }
  record(id: string): DtRecord {
    const key = id.trim();
    return this.rows.find((r) => r.id === key) ?? (/^#\d+$/.test(key) ? this.rows[+key.slice(1) - 1] : undefined) ?? fail(`Ligne introuvable : « ${key} ».`);
  }
  setValue(id: string, columnKey: string, value: unknown): void {
    const rec = this.record(id), col = this.column(columnKey);
    rec.values[col.key] = this.coerce(col, value); this.touch();
  }
  // ── édition à la souris ──
  canEdit(col: DtColumn): boolean { return this.options.editable && !col.readonly && !this.loading; }
  /** Colonnes visibles et modifiables, dans l'ordre d'affichage. */
  editableColumns(): DtColumn[] { return this.columns.filter((c) => !c.hidden && this.canEdit(c)); }
  startEdit(id: string, columnKey: string): boolean {
    const col = this.column(columnKey), rec = this.record(id);
    if (!this.canEdit(col)) return false;
    if (col.type === "boolean") return false; // une case booléenne se bascule d'un clic (toggleBoolean)
    this.editing = { id: rec.id, key: col.key }; this.touch(); return true;
  }
  cancelEdit(): void { if (this.editing) { this.editing = null; this.touch(); } }
  /** Valide la saisie : conversion selon le type (erreur DataTableError, la cellule reste en édition). Retourne true si la valeur a changé. */
  commitEdit(raw: string): boolean {
    if (!this.editing) return false;
    const rec = this.record(this.editing.id), col = this.column(this.editing.key);
    const next = this.coerce(col, raw.trim() === "" && col.type !== "text" && col.type !== "badge" ? null : raw);
    const previous = rec.values[col.key];
    this.editing = null;
    if (next === previous) { this.touch(); return false; }
    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;
  }
  toggleBoolean(id: string, columnKey: string): boolean {
    const col = this.column(columnKey), rec = this.record(id);
    if (col.type !== "boolean" || !this.canEdit(col)) return false;
    const previous = rec.values[col.key] === true, next = !previous;
    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;
  }
  /** Colonne modifiable voisine (Tab / Maj+Tab) : { id, key } de la cellule suivante, en passant à la ligne suivante de la page. */
  neighbourEditable(id: string, columnKey: string, step: 1 | -1): { id: string; key: string } | null {
    const cols = this.editableColumns().filter((c) => c.type !== "boolean"), rows = this.view().rows;
    let ci = cols.findIndex((c) => c.key === columnKey), ri = rows.findIndex((r) => r.id === id);
    if (ci < 0 || ri < 0) return null;
    ci += step;
    if (ci >= cols.length) { ci = 0; ri++; } else if (ci < 0) { ci = cols.length - 1; ri--; }
    return ri >= 0 && ri < rows.length ? { id: rows[ri].id, key: cols[ci].key } : null;
  }
  /** Valeur proposée dans le champ de saisie (nombre brut, date AAAA-MM-JJ, texte tel quel). */
  editorValue(col: DtColumn, value: unknown): string { return value === null || value === undefined ? "" : String(value); }
  /** Largeur d'une colonne en pixels (48 à 1200) ; 0 ou null : retour à la largeur automatique. */
  setColumnWidth(columnKey: string, px: number | null): void {
    const col = this.column(columnKey);
    if (px === null || px === 0) delete col.width;
    else { if (!Number.isFinite(px)) fail("Largeur : un nombre de pixels est attendu."); col.width = Math.round(Math.min(1200, Math.max(48, px))); }
    this.touch();
  }
  removeRow(id: string): void {
    const rec = this.record(id);
    if (this.editing?.id === rec.id) this.editing = null;
    this.rows = this.rows.filter((r) => r !== rec); this.selected.delete(rec.id); this.clampPage(); this.touch();
  }
  removeSelected(): number {
    const n = this.selected.size; this.rows = this.rows.filter((r) => !this.selected.has(r.id)); this.selected.clear(); this.clampPage(); this.touch(); return n;
  }
  clear(): void { this.rows = []; this.selected.clear(); this.page = 0; this.lastId = ""; this.loading = false; this.touch(); }

  // ── vue : recherche, filtres, tri, pagination ──
  display(col: DtColumn, value: unknown): string {
    if (value === null || value === undefined || value === "") return "";
    const loc = this.options.locale;
    try {
      switch (col.type) {
        case "number": return new Intl.NumberFormat(loc, col.decimals === undefined ? { maximumFractionDigits: 6 } : { minimumFractionDigits: col.decimals, maximumFractionDigits: col.decimals }).format(Number(value));
        case "currency": {
          const d = col.decimals;
          return new Intl.NumberFormat(loc, { style: "currency", currency: col.currency || "EUR", ...(d === undefined ? {} : { minimumFractionDigits: d, maximumFractionDigits: d }) }).format(Number(value));
        }
        case "percent": return `${new Intl.NumberFormat(loc, col.decimals === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: col.decimals, maximumFractionDigits: col.decimals }).format(Number(value))} %`;
        case "progress": return `${Math.round(Math.min(100, Math.max(0, Number(value))))} %`;
        case "date": { const ms = parseDateValue(value); return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(loc, { day: "2-digit", month: "2-digit", year: "numeric" }) : String(value); }
        case "boolean": return value === true ? "Oui" : "Non";
        default: return String(value);
      }
    } catch { return String(value); }
  }
  private matchesFilter(col: DtColumn, value: unknown, filter: string): boolean {
    const f = filter.trim(); if (f === "") return true;
    if (col.type === "number" || col.type === "currency" || col.type === "percent" || col.type === "progress") {
      const m = /^(>=|<=|!=|<>|>|<|=)\s*(.+)$/.exec(f);
      if (m) {
        const x = Number(value), y = parseNumeric(m[2]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        return m[1] === ">" ? x > y : m[1] === "<" ? x < y : m[1] === ">=" ? x >= y : m[1] === "<=" ? x <= y : m[1] === "=" ? x === y : x !== y;
      }
    }
    if (col.type === "boolean") { const b = parseBoolean(f); if (b !== null) return value === b; }
    const hay = norm(`${this.display(col, value)} ${value ?? ""}`);
    return hay.includes(norm(f));
  }
  /** Lignes après recherche et filtres, avant pagination, dans l'ordre de tri. */
  filteredRows(): DtRecord[] {
    const terms = norm(this.query).split(/\s+/).filter(Boolean);
    let list = this.rows.filter((r) => {
      for (const [key, f] of Object.entries(this.filters)) { const col = this.columns.find((c) => c.key === key); if (col && !this.matchesFilter(col, r.values[key], f)) return false; }
      if (!terms.length) return true;
      const hay = norm(this.columns.filter((c) => !c.hidden).map((c) => `${this.display(c, r.values[c.key])} ${r.values[c.key] ?? ""}`).join(" "));
      return terms.every((t) => hay.includes(t));
    });
    if (this.sort) {
      const col = this.columns.find((c) => c.key === this.sort!.key);
      if (col) {
        const dir = this.sort.dir === "asc" ? 1 : -1;
        const keyOf = (r: DtRecord): number | string | null => {
          const v = r.values[col.key]; if (v === null || v === undefined || v === "") return null;
          if (col.type === "date") { const ms = parseDateValue(v); return Number.isFinite(ms) ? ms : null; }
          if (col.type === "boolean") return v === true ? 1 : 0;
          if (col.type === "text" || col.type === "badge") return String(v);
          return Number(v);
        };
        const collator = new Intl.Collator(this.options.locale, { numeric: true, sensitivity: "base" });
        list = list.map((r, i) => ({ r, i, k: keyOf(r) })).sort((a, b) => {
          if (a.k === null && b.k === null) return a.i - b.i;
          if (a.k === null) return 1; if (b.k === null) return -1; // les vides restent en bas quel que soit le sens
          const c = typeof a.k === "number" && typeof b.k === "number" ? a.k - b.k : collator.compare(String(a.k), String(b.k));
          return c !== 0 ? c * dir : a.i - b.i;
        }).map((x) => x.r);
      }
    }
    return list;
  }
  private pageSizeValue(): number { return this.options.pageSize > 0 ? this.options.pageSize : 0; }
  pageCount(filteredLength = this.filteredRows().length): number { const s = this.pageSizeValue(); return s ? Math.max(1, Math.ceil(filteredLength / s)) : 1; }
  private clampPage(): void { this.page = Math.min(Math.max(0, this.page), this.pageCount() - 1); }
  view(): DtView {
    const all = this.filteredRows(), s = this.pageSizeValue(), pageCount = this.pageCount(all.length);
    const page = Math.min(Math.max(0, this.page), pageCount - 1);
    const rows = s ? all.slice(page * s, page * s + s) : all;
    return { rows, total: this.rows.length, filtered: all.length, page, pageCount, from: rows.length ? (s ? page * s : 0) + 1 : 0, to: (s ? page * s : 0) + rows.length };
  }
  setSort(key: string | null, dir?: "asc" | "desc"): void {
    if (key === null) this.sort = null;
    else {
      const col = this.column(key);
      if (col.sortable === false) fail(`La colonne « ${col.key} » n'est pas triable.`);
      this.sort = { key: col.key, dir: dir ?? (this.sort?.key === col.key && this.sort.dir === "asc" ? "desc" : "asc") };
    }
    this.page = 0; this.touch();
  }
  setQuery(text: string): void { this.query = text.slice(0, 200); this.page = 0; this.touch(); }
  setFilter(key: string, value: string): void { const col = this.column(key); if (value.trim() === "") delete this.filters[col.key]; else this.filters[col.key] = value.slice(0, 200); this.page = 0; this.touch(); }
  clearFilters(): void { this.filters = {}; this.query = ""; this.page = 0; this.touch(); }
  goToPage(n: number): void { this.page = Math.min(Math.max(0, Math.floor(n)), this.pageCount() - 1); this.touch(); }
  setPageSize(n: number): void { if (!Number.isInteger(n) || n < 0 || n > 1000) fail("Taille de page : un entier de 0 (tout afficher) à 1000."); this.options.pageSize = n; this.page = 0; this.touch(); }

  // ── sélection ──
  select(id: string, on?: boolean): boolean {
    if (this.options.selection === "none") return false;
    const rec = this.record(id), was = this.selected.has(rec.id), next = on ?? !was;
    if (next === was && (this.options.selection === "multiple" || next)) return false;
    if (this.options.selection === "single") this.selected.clear();
    if (next) this.selected.add(rec.id); else this.selected.delete(rec.id);
    this.touch(); return true;
  }
  selectAll(on: boolean): void {
    if (this.options.selection !== "multiple") { if (on) fail("Sélection multiple désactivée (dt-option \"T\" selection multiple)."); }
    if (on) for (const r of this.filteredRows()) this.selected.add(r.id); else this.selected.clear();
    this.touch();
  }
  /** Identifiants sélectionnés dans l'ordre d'affichage du tableau. */
  selectedIds(): string[] { return this.rows.filter((r) => this.selected.has(r.id)).map((r) => r.id); }

  // ── agrégats ──
  aggregate(columnKey: string, fn: DtAggregate, scope: "filtered" | "all" = "filtered"): number {
    const col = this.column(columnKey);
    const list = scope === "all" ? this.rows : this.filteredRows();
    if (fn === "count") return list.filter((r) => r.values[col.key] !== null && r.values[col.key] !== undefined && r.values[col.key] !== "").length;
    if (col.type === "text" || col.type === "badge" || col.type === "boolean" || col.type === "date") return fail(`« ${fn} » demande une colonne numérique (la colonne « ${col.key} » est de type ${col.type}).`);
    const nums = list.map((r) => r.values[col.key]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (!nums.length) return 0;
    switch (fn) {
      case "sum": return nums.reduce((a, b) => a + b, 0);
      case "avg": return nums.reduce((a, b) => a + b, 0) / nums.length;
      case "min": return Math.min(...nums);
      default: return Math.max(...nums);
    }
  }

  // ── export ──
  toRecords(scope: "filtered" | "all" = "filtered"): Record<string, unknown>[] {
    return (scope === "all" ? this.rows : this.filteredRows()).map((r) => ({ id: r.id, ...r.values }));
  }
  toJson(scope: "filtered" | "all" = "filtered"): string { return JSON.stringify(this.toRecords(scope)); }
  toCsv(scope: "filtered" | "all" = "filtered", delimiter = ";"): string {
    const cols = this.columns.filter((c) => !c.hidden);
    const lines = [cols.map((c) => csvCell(c.label, delimiter)).join(delimiter)];
    for (const r of scope === "all" ? this.rows : this.filteredRows()) lines.push(cols.map((c) => { const v = r.values[c.key]; return csvCell(v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "oui" : "non") : String(v), delimiter); }).join(delimiter));
    return lines.join("\r\n");
  }
}

// ───────────────────────────── opérations (commandes « dt-* ») ─────────────────────────────
const ORDER_WORDS: Record<string, "asc" | "desc"> = { croissant: "asc", asc: "asc", ascending: "asc", "décroissant": "desc", decroissant: "desc", desc: "desc", descending: "desc" };
const AGG_WORDS: Record<string, DtAggregate> = { somme: "sum", sum: "sum", total: "sum", moyenne: "avg", avg: "avg", average: "avg", moy: "avg", minimum: "min", min: "min", maximum: "max", max: "max", compter: "count", count: "count", nombre: "count" };
const DENSITY_WORDS: Record<string, DtDensity> = { compacte: "compact", compact: "compact", normale: "normal", normal: "normal", "confortable": "comfortable", "aeree": "comfortable", "aérée": "comfortable" };
const SELECTION_WORDS: Record<string, DtSelectionMode> = { aucune: "none", none: "none", non: "none", simple: "single", single: "single", une: "single", multiple: "multiple", plusieurs: "multiple" };
function flag(value: string, label: string): boolean {
  const b = parseBoolean(value);
  return b === null || value.trim() === "" ? fail(`${label} : valeur vrai/faux attendue (reçu « ${value} »).`) : b;
}

/** Opérations de commande : `op` et ses arguments (déjà évalués) → texte résultat éventuel. Toute erreur est une DataTableError. */
export function runDataTableOp(t: DataTable, op: string, args: string[]): string | void {
  const need = (n: number) => { if (args.length < n) fail("Arguments manquants pour cette commande."); };
  switch (op) {
    case "columns": need(1); t.setColumns(args[0]); return;
    case "fill": need(1); return String(t.setRows(args[0]));
    case "csv": { need(1); const header = args[1] === undefined ? true : flag(args[1], "Entête"); return String(t.setCsv(args[0], header)); }
    case "add": need(1); return t.addRow(args);
    case "add-object": { need(1); let o: unknown; try { o = JSON.parse(args[0]); } catch { return fail("Ligne : objet JSON invalide."); } if (!o || typeof o !== "object") return fail("Ligne : un objet JSON est attendu."); return t.addRow(o as Record<string, unknown>); }
    case "set": need(3); t.setValue(args[0], args[1], args[2]); return;
    case "remove": need(1); t.removeRow(args[0]); return;
    case "remove-selected": return String(t.removeSelected());
    case "clear": t.clear(); return;
    case "sort": {
      need(1);
      const dir = args[1] === undefined || args[1] === "" ? undefined : (ORDER_WORDS[norm(args[1])] ?? fail("Ordre attendu : croissant ou decroissant."));
      t.setSort(args[0], dir ?? "asc"); return;
    }
    case "sort-clear": t.setSort(null); return;
    case "search": t.setQuery(args[0] ?? ""); return;
    case "filter": need(2); t.setFilter(args[0], args[1]); return;
    case "filter-clear": t.clearFilters(); return;
    case "page": {
      need(1); const w = norm(args[0]);
      if (["suivante", "suivant", "next"].includes(w)) t.goToPage(t.page + 1);
      else if (["precedente", "precedent", "previous", "prev"].includes(w)) t.goToPage(t.page - 1);
      else if (["premiere", "premier", "first"].includes(w)) t.goToPage(0);
      else if (["derniere", "dernier", "last"].includes(w)) t.goToPage(t.pageCount() - 1);
      else { const n = Number(args[0]); if (!Number.isInteger(n) || n < 1) fail("Page : un numéro à partir de 1, ou suivante, precedente, premiere, derniere."); t.goToPage(n - 1); }
      return;
    }
    case "page-info": { const v = t.view(); return `${v.page + 1}/${v.pageCount}`; }
    case "page-size": need(1); t.setPageSize(Number(args[0])); return;
    case "select": {
      need(1); const w = norm(args[0]);
      if (["tout", "toutes", "all"].includes(w)) t.selectAll(true);
      else if (["aucun", "aucune", "none", "rien"].includes(w)) t.selectAll(false);
      else { if (t.options.selection === "none") fail('La sélection est désactivée (dt-option "T" selection simple|multiple).'); t.select(args[0], args[1] === undefined ? true : flag(args[1], "Sélection")); }
      return;
    }
    case "selection": return t.selectedIds().join(",");
    case "selection-value": { need(1); const col = t.column(args[0]); const id = t.selectedIds()[0]; if (id === undefined) return ""; const v = t.record(id).values[col.key]; return v === null || v === undefined ? "" : String(v); }
    case "row": { need(1); const r = t.record(args[0]); return JSON.stringify({ id: r.id, ...r.values }); }
    case "value": { need(2); const v = t.record(args[0]).values[t.column(args[1]).key]; return v === null || v === undefined ? "" : String(v); }
    case "last-id": return t.lastId;
    case "count": {
      const what = norm(args[0] ?? "filtre");
      if (["total", "all", "tout"].includes(what)) return String(t.rows.length);
      if (["selection", "selectionnes", "selected"].includes(what)) return String(t.selected.size);
      if (["filtre", "filtrees", "filtered", "visible"].includes(what)) return String(t.filteredRows().length);
      return fail("Compter : total, filtre ou selection.");
    }
    case "calc": {
      need(2); const fn = AGG_WORDS[norm(args[1])] ?? fail("Calcul attendu : somme, moyenne, min, max ou compter.");
      const v = t.aggregate(args[0], fn, args[2] !== undefined && ["total", "tout", "all"].includes(norm(args[2])) ? "all" : "filtered");
      return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12)));
    }
    case "export": {
      const kind = norm(args[0] ?? "csv"), scope = args[1] !== undefined && ["total", "tout", "all"].includes(norm(args[1])) ? "all" : "filtered";
      if (kind === "csv") return t.toCsv(scope);
      if (kind === "json") return t.toJson(scope);
      return fail("Format d'export attendu : csv ou json.");
    }
    case "option": {
      need(2); const name = norm(args[0]), v = args[1];
      switch (name) {
        case "rayures": case "striped": t.options.striped = flag(v, "Rayures"); break;
        case "survol": case "hover": t.options.hoverable = flag(v, "Survol"); break;
        case "recherche": case "search": t.options.searchable = flag(v, "Recherche"); break;
        case "entete-fixe": case "sticky": t.options.stickyHeader = flag(v, "Entête fixe"); break;
        case "edition": case "editable": t.options.editable = flag(v, "Édition"); if (!t.options.editable) t.editing = null; break;
        case "redimensionnement": case "resizable": t.options.resizable = flag(v, "Redimensionnement"); break;
        case "numeros": case "numbers": t.options.rowNumbers = flag(v, "Numéros"); break;
        case "densite": case "density": t.options.density = DENSITY_WORDS[norm(v)] ?? fail("Densité attendue : compacte, normale ou confortable."); break;
        case "selection": { const m = SELECTION_WORDS[norm(v)] ?? fail("Sélection attendue : aucune, simple ou multiple."); t.options.selection = m; if (m === "none") t.selected.clear(); else if (m === "single" && t.selected.size > 1) { const keep = t.selectedIds()[0]; t.selected.clear(); t.selected.add(keep); } break; }
        case "message-vide": case "empty": t.options.emptyText = v.slice(0, 200); break;
        case "langue": case "locale": if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(v)) fail("Langue attendue au format fr, fr-FR ou en-US."); t.options.locale = v; break;
        default: return fail(`Option inconnue : « ${args[0]} ». Options : rayures, survol, recherche, entete-fixe, numeros, edition, redimensionnement, densite, selection, message-vide, langue.`);
      }
      t.revision++; return;
    }
    case "loading": { t.loading = args[0] === undefined ? true : flag(args[0], "Chargement"); t.revision++; return; }
    case "footer": {
      need(2); const col = t.column(args[0]), w = norm(args[1]);
      if (["aucun", "aucune", "none", "non"].includes(w)) delete t.footer[col.key];
      else { const fn = AGG_WORDS[w] ?? fail("Pied attendu : somme, moyenne, min, max, compter ou aucun."); if (fn !== "count" && (col.type === "text" || col.type === "badge" || col.type === "boolean" || col.type === "date")) fail(`« ${w} » demande une colonne numérique.`); t.footer[col.key] = fn; }
      t.revision++; return;
    }
    case "has-column": { need(1); try { t.column(args[0]); return "1"; } catch { return "0"; } }
    case "has-row": { need(1); try { t.record(args[0]); return "1"; } catch { return "0"; } }
    case "column-width": { need(2); const w = norm(args[1]); t.setColumnWidth(args[0], ["auto", "automatique", "0"].includes(w) ? null : parseNumeric(args[1])); return; }
    case "last-edit": return t.lastEdit ? JSON.stringify({ id: t.lastEdit.id, column: t.lastEdit.column, value: t.lastEdit.value, previous: t.lastEdit.previous }) : "";
    case "last-edit-value": { const e = t.lastEdit; if (!e) return ""; if (args[0] !== undefined && norm(args[0]) === "json") return runDataTableOp(t, "last-edit", []); const v = args[0] === undefined || norm(args[0]) === "valeur" || norm(args[0]) === "value" ? e.value : norm(args[0]) === "avant" || norm(args[0]) === "previous" ? e.previous : norm(args[0]) === "ligne" || norm(args[0]) === "row" ? e.id : norm(args[0]) === "colonne" || norm(args[0]) === "column" ? e.column : fail("Modification : valeur, avant, ligne ou colonne."); return v === null || v === undefined ? "" : String(v); }
    case "column-visible": { need(2); t.column(args[0]).hidden = !flag(args[1], "Visible"); t.revision++; return; }
    default: return fail(`Opération de tableau inconnue : ${op}.`);
  }
}

// ───────────────────────────── rendu HTML ─────────────────────────────
const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
/** Couleur de badge : choisie dans la table de la colonne, sinon stable selon le texte (même valeur = même couleur). */
export function badgeColor(col: DtColumn, value: string): DtBadgeColor {
  const mapped = col.badges?.[value] ?? Object.entries(col.badges ?? {}).find(([k]) => norm(k) === norm(value))?.[1];
  if (mapped) return mapped;
  const w = norm(value);
  if (/^(paye|payee|actif|active|termine|terminee|valide|validee|ok|disponible|en stock|livre|livree|accepte|accepte|done|paid|active|success)/.test(w)) return "green";
  if (/^(en attente|attente|en cours|pending|brouillon|partiel|a payer|a valider)|\b(faible|bas|low)\b/.test(w)) return "amber";
  if (/^(annule|annulee|refuse|refusee|rejete|erreur|echec|impaye|en retard|retard|rupture|bloque|inactif|cancel|failed|overdue)/.test(w)) return "red";
  let h = 0; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (["blue", "violet", "gray"] as DtBadgeColor[])[h % 3];
}
const alignOf = (col: DtColumn): "left" | "center" | "right" => col.align ?? (col.type === "number" || col.type === "currency" || col.type === "percent" ? "right" : col.type === "boolean" ? "center" : "left");

function cellHtml(t: DataTable, col: DtColumn, value: unknown): string {
  if (value === null || value === undefined || value === "") return `<span class="dt2-empty" aria-label="vide">—</span>`;
  const text = t.display(col, value);
  switch (col.type) {
    case "badge": return `<span class="dt2-badge dt2-badge--${badgeColor(col, String(value))}">${esc(text)}</span>`;
    case "boolean": return value === true ? `<span class="dt2-bool dt2-bool--yes" role="img" aria-label="Oui">✓</span>` : `<span class="dt2-bool dt2-bool--no" role="img" aria-label="Non">—</span>`;
    case "progress": { const pct = Math.round(Math.min(100, Math.max(0, Number(value)))); return `<span class="dt2-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(col.label)}"><span class="dt2-progress-bar" style="width:${pct}%"></span><span class="dt2-progress-text">${pct} %</span></span>`; }
    default: return esc(text);
  }
}

function editorHtml(t: DataTable, col: DtColumn, value: unknown, widgetId: string): string {
  const listId = `dt-list-${widgetId}-${col.key}`;
  const type = col.type === "date" ? "date" : "text";
  const mode = col.type === "number" || col.type === "currency" || col.type === "percent" || col.type === "progress" ? ` inputmode="decimal"` : "";
  const options = col.type === "badge" ? [...new Set(t.rows.map((r) => r.values[col.key]).filter((v) => v !== null && v !== undefined && v !== "").map(String))].sort().slice(0, 50) : [];
  return `<input class="dt2-editor" type="${type}"${mode} data-dt-editor value="${esc(t.editorValue(col, value))}" aria-label="Modifier ${esc(col.label)}" autocomplete="off"${options.length ? ` list="${esc(listId)}"` : ""}>`
    + (options.length ? `<datalist id="${esc(listId)}">${options.map((o) => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : "");
}

export interface DtRenderOptions {
  /** Identifiant du composant (attribut data-dt). */
  id: string;
  /** Nom accessible du tableau. */
  label?: string;
  /** Titre affiché au-dessus du tableau. */
  title?: string;
}
/** HTML complet du composant. Les attributs data-dt-* (sort, row, page, search, size, all, check) sont lus par le Studio. */
export function renderDataTable(t: DataTable, r: DtRenderOptions): string {
  const v = t.view(), o = t.options;
  const cols = t.columns.filter((c) => !c.hidden);
  const multi = o.selection === "multiple", selectable = o.selection !== "none";
  const sortKey = t.sort?.key;
  const colspan = cols.length + (multi ? 1 : 0) + (o.rowNumbers ? 1 : 0);
  const aria = esc(r.label || r.title || "Tableau de données");

  const toolbar = o.searchable || t.selected.size > 0
    ? `<div class="dt2-toolbar">${o.searchable ? `<label class="dt2-search"><span class="dt2-search-icon" aria-hidden="true">⌕</span><input type="search" data-dt-search="${esc(r.id)}" value="${esc(t.query)}" placeholder="Rechercher…" aria-label="Rechercher dans ${aria}" autocomplete="off"></label>` : ""}`
      + `${Object.keys(t.filters).length ? `<button type="button" class="dt2-chip" data-dt-clear-filters="${esc(r.id)}" title="Effacer les filtres">${Object.keys(t.filters).length} filtre${Object.keys(t.filters).length > 1 ? "s" : ""} ✕</button>` : ""}`
      + `<span class="dt2-grow"></span>${t.selected.size ? `<span class="dt2-selected" aria-live="polite">${t.selected.size} sélectionnée${t.selected.size > 1 ? "s" : ""}</span>` : ""}</div>`
    : "";

  const head = cols.map((c) => {
    const sortable = c.sortable !== false, active = sortKey === c.key, dir = active ? t.sort!.dir : null;
    const ariaSort = active ? (dir === "asc" ? "ascending" : "descending") : "none";
    const label = sortable
      ? `<button type="button" class="dt2-sort${active ? " is-active" : ""}" data-dt-sort="${esc(c.key)}" title="Trier par ${esc(c.label)}"><span class="dt2-th-label">${esc(c.label)}</span><span class="dt2-arrow" aria-hidden="true">${dir === "asc" ? "▲" : dir === "desc" ? "▼" : "↕"}</span></button>`
      : `<span class="dt2-th-label">${esc(c.label)}</span>`;
    const grip = o.resizable ? `<span class="dt2-resizer" data-dt-resize="${esc(c.key)}" role="separator" aria-orientation="vertical" aria-label="Redimensionner la colonne ${esc(c.label)}" title="Glisser pour redimensionner (double-clic : largeur automatique)"></span>` : "";
    return `<th scope="col" class="dt2-th dt2-${alignOf(c)}" aria-sort="${ariaSort}" data-dt-col="${esc(c.key)}">${label}${grip}</th>`;
  }).join("");
  const allOnPage = v.rows.length > 0 && v.rows.every((x) => t.selected.has(x.id));
  const checkHead = multi ? `<th scope="col" class="dt2-th dt2-check"><input type="checkbox" data-dt-all aria-label="Tout sélectionner"${allOnPage ? " checked" : ""}></th>` : "";
  const numHead = o.rowNumbers ? `<th scope="col" class="dt2-th dt2-num-col">#</th>` : "";

  const sized = cols.some((c) => c.width);
  const colgroup = sized
    ? `<colgroup>${multi ? `<col style="width:44px">` : ""}${o.rowNumbers ? `<col style="width:48px">` : ""}${cols.map((c) => `<col${c.width ? ` style="width:${c.width}px"` : ""}>`).join("")}</colgroup>`
    : "";
  const tableStyle = sized ? ` style="table-layout:fixed;width:max(100%,${(multi ? 44 : 0) + (o.rowNumbers ? 48 : 0) + cols.reduce((n, c) => n + (c.width || 120), 0)}px)"` : "";

  let body: string;
  if (t.loading) {
    body = Array.from({ length: Math.min(Math.max(o.pageSize || 5, 3), 6) }, () => `<tr class="dt2-skeleton-row" aria-hidden="true">${checkHead ? `<td class="dt2-td dt2-check"></td>` : ""}${o.rowNumbers ? `<td class="dt2-td"></td>` : ""}${cols.map(() => `<td class="dt2-td"><span class="dt2-skeleton"></span></td>`).join("")}</tr>`).join("");
  } else if (!v.rows.length) {
    const message = t.rows.length ? "Aucun résultat pour cette recherche." : o.emptyText;
    body = `<tr><td class="dt2-td dt2-emptyrow" colspan="${Math.max(1, colspan)}"><div class="dt2-emptybox"><span class="dt2-emptyicon" aria-hidden="true">▤</span><span>${esc(message)}</span></div></td></tr>`;
  } else {
    body = v.rows.map((rec, i) => {
      const sel = t.selected.has(rec.id);
      const check = multi ? `<td class="dt2-td dt2-check"><input type="checkbox" data-dt-check="${esc(rec.id)}" aria-label="Sélectionner la ligne ${v.from + i}"${sel ? " checked" : ""}></td>` : "";
      const num = o.rowNumbers ? `<td class="dt2-td dt2-num-col">${v.from + i}</td>` : "";
      return `<tr class="dt2-tr${sel ? " is-selected" : ""}" data-dt-row="${esc(rec.id)}" tabindex="0"${selectable ? ` aria-selected="${sel}"` : ""}>${check}${num}${cols.map((c) => {
        const v = rec.values[c.key], editingHere = t.editing?.id === rec.id && t.editing.key === c.key;
        let inner: string;
        if (editingHere) inner = editorHtml(t, c, v, r.id);
        else if (c.type === "boolean" && t.canEdit(c)) inner = `<button type="button" class="dt2-bool-btn" data-dt-toggle="${esc(rec.id)}" data-dt-col="${esc(c.key)}" aria-label="Basculer ${esc(c.label)} (actuellement ${v === true ? "oui" : "non"})">${cellHtml(t, c, v)}</button>`;
        else inner = cellHtml(t, c, v);
        return `<td class="dt2-td dt2-${alignOf(c)}${editingHere ? " is-editing" : t.canEdit(c) && c.type !== "boolean" ? " dt2-editable" : ""}" data-dt-col="${esc(c.key)}">${inner}</td>`;
      }).join("")}</tr>`;
    }).join("");
  }

  const footKeys = cols.filter((c) => t.footer[c.key]);
  const foot = footKeys.length && !t.loading
    ? `<tfoot><tr class="dt2-foot">${multi ? `<td class="dt2-td"></td>` : ""}${o.rowNumbers ? `<td class="dt2-td"></td>` : ""}${cols.map((c, i) => {
      const fn = t.footer[c.key];
      if (!fn) return `<td class="dt2-td">${i === 0 && !multi ? `<span class="dt2-foot-label">Total</span>` : ""}</td>`;
      const n = t.aggregate(c.key, fn);
      const shown = fn === "count" ? new Intl.NumberFormat(o.locale).format(n) : t.display(c.type === "progress" ? { ...c, type: "percent" } : c, n);
      const lab = fn === "sum" ? "Somme" : fn === "avg" ? "Moyenne" : fn === "min" ? "Min" : fn === "max" ? "Max" : "Nombre";
      return `<td class="dt2-td dt2-${alignOf(c)}"><span class="dt2-foot-label">${lab}</span> <strong>${esc(shown)}</strong></td>`;
    }).join("")}</tr></tfoot>`
    : "";

  const sizeOptions = [...new Set([...PAGE_SIZES, o.pageSize].filter((n) => n > 0))].sort((a, b) => a - b);
  const summary = v.filtered === 0 ? "0 résultat" : `${new Intl.NumberFormat(o.locale).format(v.from)}–${new Intl.NumberFormat(o.locale).format(v.to)} sur ${new Intl.NumberFormat(o.locale).format(v.filtered)}${v.filtered !== v.total ? ` (${new Intl.NumberFormat(o.locale).format(v.total)} au total)` : ""}`;
  const pager = `<div class="dt2-footer"><span class="dt2-summary" aria-live="polite">${esc(summary)}</span><span class="dt2-grow"></span>`
    + (o.pageSize > 0 ? `<label class="dt2-size">Lignes <select data-dt-size="${esc(r.id)}" aria-label="Lignes par page">${sizeOptions.map((n) => `<option value="${n}"${n === o.pageSize ? " selected" : ""}>${n}</option>`).join("")}</select></label>`
      + `<nav class="dt2-pager" aria-label="Pagination"><button type="button" class="dt2-pgbtn" data-dt-page="prev" aria-label="Page précédente"${v.page <= 0 ? " disabled" : ""}>‹</button><span class="dt2-pageinfo">${v.page + 1} / ${v.pageCount}</span><button type="button" class="dt2-pgbtn" data-dt-page="next" aria-label="Page suivante"${v.page >= v.pageCount - 1 ? " disabled" : ""}>›</button></nav>` : "")
    + `</div>`;

  return `<div class="dt2 dt2--${o.density}${o.striped ? " dt2--striped" : ""}${o.hoverable ? " dt2--hover" : ""}${o.stickyHeader ? " dt2--sticky" : ""}${t.loading ? " is-loading" : ""}" data-dt="${esc(r.id)}">`
    + (r.title ? `<div class="dt2-title">${esc(r.title)}</div>` : "")
    + (t.notice ? `<div class="dt2-notice" role="alert">${esc(t.notice)}</div>` : "")
    + toolbar
    + `<div class="dt2-scroll" role="region" aria-label="${aria}" tabindex="0"><table class="dt2-table" aria-busy="${t.loading}" aria-rowcount="${v.filtered}"${tableStyle}>${colgroup}<thead><tr>${checkHead}${numHead}${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`
    + pager + `</div>`;
}
