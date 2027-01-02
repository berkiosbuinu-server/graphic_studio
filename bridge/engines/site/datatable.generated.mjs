// FICHIER GÉNÉRÉ par scripts/generate-site-datatable.mjs depuis studio/src/model/datatable.ts — ne pas modifier à la main.
// BERKIOS GRAPHIC v0.7.307 — composant « DataTable » (tableau de données moderne, rempli par le code).
//
// Module pur : sans DOM, sans eval. Il contient
//   • le modèle de données (colonnes typées, lignes identifiées, tri, recherche, filtres, pagination, sélection, agrégats) ;
//   • les opérations appelées par les commandes BERKIOS CODE « dt-* » (voir runDataTableOp) ;
//   • le rendu HTML (renderDataTable) : les événements sont branchés par le Studio (aperçu) via les attributs data-dt-*.
//
// Convention : toutes les valeurs affichées sont échappées ; les nombres et les dates sont formatés selon la langue (fr-FR par défaut).

export class DataTableError extends Error {}
const fail = (message        )        => { throw new DataTableError(message); };

// ───────────────────────────── types ─────────────────────────────
                                                                                                                  
                                                             
                                                             
                                                                  
                                                                                  

                           
              
                
                     
                                      
                                                                                 
                 
                     
                                                         
                    
                                                              
                    
                                                                                                                       
                                        
                   
                                                                                                              
                     
 
                                                                         
                            
                   
                     
                     
                             
                      
                                             
                   
                        
                    
                 
                                                          
                      
                                                                                                                      
                    
                                                                         
                     
 
                                                                                                                                        

export const DEFAULT_OPTIONS            = {
  striped: true, hoverable: true, density: "normal", selection: "none", searchable: true, pageSize: 10, stickyHeader: true,
  emptyText: "Aucune donnée à afficher.", locale: "fr-FR", rowNumbers: false, editable: false, resizable: true,
};
export const MAX_ROWS = 100000;
export const MAX_COLUMNS = 100;
export const PAGE_SIZES = [5, 10, 25, 50, 100];

// ───────────────────────────── vocabulaire (français + anglais) ─────────────────────────────
const TYPE_WORDS                               = {
  texte: "text", text: "text", string: "text",
  nombre: "number", number: "number", entier: "number", decimal: "number", "décimal": "number", int: "number", float: "number",
  monnaie: "currency", devise: "currency", currency: "currency", montant: "currency", prix: "currency",
  pourcentage: "percent", pourcent: "percent", percent: "percent", "%": "percent",
  date: "date", jour: "date",
  booleen: "boolean", "booléen": "boolean", boolean: "boolean", bool: "boolean", "vrai-faux": "boolean", case: "boolean",
  badge: "badge", etiquette: "badge", "étiquette": "badge", statut: "badge", status: "badge",
  progression: "progress", progress: "progress", barre: "progress",
};
const COLOR_WORDS                               = {
  vert: "green", green: "green", orange: "amber", ambre: "amber", amber: "amber", jaune: "amber", yellow: "amber",
  rouge: "red", red: "red", bleu: "blue", blue: "blue", violet: "violet", purple: "violet", gris: "gray", gray: "gray", grey: "gray",
};
const TRUE_WORDS = new Set(["true", "vrai", "oui", "yes", "1", "on", "x", "✓", "✔"]);
const FALSE_WORDS = new Set(["false", "faux", "non", "no", "0", "off", ""]);
const norm = (s         )         => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr").trim();

export function parseType(word        )               {
  return TYPE_WORDS[norm(word)] ?? fail(`Type de colonne inconnu : « ${word.trim()} ». Types : texte, nombre, monnaie, pourcentage, date, booleen, badge, progression.`);
}
export function parseBoolean(value         )                 {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const w = norm(value);
  if (TRUE_WORDS.has(w)) return true;
  if (FALSE_WORDS.has(w)) return false;
  return null;
}
/** Nombre depuis un texte « 1 234,5 » / « 1234.5 » / « 12 % » ; NaN si impossible. */
export function parseNumeric(value         )         {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const t = String(value ?? "").replace(/[\s  ]/g, "").replace(/%$/, "").replace(",", ".");
  return t === "" ? NaN : Number(t);
}
/** Date locale AAAA-MM-JJ[ HH:mm] ou JJ/MM/AAAA → millisecondes ; NaN si impossible. */
export function parseDateValue(value         )         {
  if (value instanceof Date) return value.getTime();
  const t = String(value ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)).getTime();
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();
  return NaN;
}

const prettify = (key        )         => {
  const t = key.replace(/[_-]+/g, " ").replace(/([a-zà-ÿ])([A-Z])/g, "$1 $2").trim();
  return t ? t[0].toLocaleUpperCase("fr") + t.slice(1) : key;
};
const KEY_RE = /^[\p{L}_][\p{L}\p{N}_-]*$/u;
const safeKey = (raw        )         => {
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
export function parseColumns(input                    )             {
  let raw           ;
  if (Array.isArray(input)) raw = input;
  else {
    const text = String(input ?? "").trim();
    if (text === "") return [];
    if (text.startsWith("[")) { try { raw = JSON.parse(text)             ; } catch { return fail("Colonnes : JSON invalide."); } if (!Array.isArray(raw)) return fail("Colonnes : un tableau JSON est attendu."); }
    else raw = text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  }
  if (raw.length > MAX_COLUMNS) fail(`Trop de colonnes (${MAX_COLUMNS} au plus).`);
  const seen = new Set        ();
  return raw.map((entry)           => {
    let col          ;
    if (typeof entry === "string") {
      const [k, l, t, o1, o2] = entry.split(":").map((s) => s.trim());
      const key = safeKey(k);
      let label = l || prettify(key), align                   ;
      if (/^[<>=]/.test(label)) { align = label[0] === ">" ? "right" : label[0] === "<" ? "left" : "center"; label = label.slice(1).trim() || prettify(key); }
      col = { key, label, type: t ? parseType(t) : "text" };
      if (align) col.align = align;
      if (col.type === "currency") { if (o1 && /^[A-Za-z]{3}$/.test(o1)) col.currency = o1.toUpperCase(); else if (o1 && /^\d+$/.test(o1)) col.decimals = +o1; if (o2 && /^\d+$/.test(o2)) col.decimals = +o2; }
      else if ((col.type === "number" || col.type === "percent") && o1 && /^\d+$/.test(o1)) col.decimals = +o1;
    } else if (entry && typeof entry === "object") {
      const e = entry                           ;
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
        for (const [value, color] of Object.entries(badges                           )) { const c = COLOR_WORDS[norm(color)]; if (c) col.badges[value] = c; }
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
export function parseCsv(text        , delimiter         )             {
  const src = text.replace(/^﻿/, "");
  if (src.trim() === "") return [];
  const first = src.split(/\r?\n/, 1)[0];
  const counts = [";", "\t", "|", ","].map((d) => ({ d, n: first.split(d).length - 1 }));
  const best = counts.reduce((a, b) => (b.n > a.n ? b : a));
  const delim = delimiter ?? (best.n > 0 ? best.d : ",");
  const rows             = []; let row           = [], cell = "", quoted = false;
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
const csvCell = (value        , delim        )         => (/["\r\n]/.test(value) || value.includes(delim) ? `"${value.replace(/"/g, '""')}"` : value);

// ───────────────────────────── tableau ─────────────────────────────
export class DataTable {
  columns             = [];
  options           ;
  rows             = [];
  query = "";
  sort                                              = null;
  filters                         = {};
  page = 0;
  selected = new Set        ();
  loading = false;
  /** Pied de tableau : agrégat affiché sous chaque colonne. */
  footer                              = {};
  lastId = "";
  /** Cellule en cours de modification (rendue comme champ de saisie). */
  editing                                     = null;
  /** Dernière modification de cellule faite à la souris ou au clavier : lue par le code avec dt-derniere-modification. */
  lastEdit                                                                           = null;
  /** Message d'erreur de configuration (colonnes ou données initiales invalides), affiché au-dessus du tableau. */
  notice = "";
          counter = 0;
  /** Incrémenté à chaque modification des données ou de la vue (sert à détecter un changement). */
  revision = 0;

  constructor(options                     = {}) { this.options = { ...DEFAULT_OPTIONS, ...options }; }

  // ── colonnes ──
  setColumns(input                    )       {
    this.columns = parseColumns(input);
    this.sort = null; this.filters = {}; this.footer = {}; this.page = 0;
    this.rows = this.rows.map((r) => ({ id: r.id, values: this.coerceRecord(r.values) }));
    this.touch();
  }
  column(key        )           {
    const k = norm(key);
    const byKey = this.columns.find((c) => norm(c.key) === k) ?? this.columns.find((c) => norm(c.label) === k);
    if (byKey) return byKey;
    if (/^\d+$/.test(key.trim())) { const c = this.columns[+key.trim() - 1]; if (c) return c; }
    return fail(`Colonne introuvable : « ${key.trim()} ». Colonnes : ${this.columns.map((c) => c.key).join(", ") || "(aucune — utilisez dt-colonnes)"}.`);
  }
          touch()       { this.revision++; }

  // ── valeurs ──
  coerce(col          , value         )          {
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
          coerceRecord(values                         )                          {
    const out                          = {};
    for (const col of this.columns) out[col.key] = this.coerce(col, values[col.key]);
    return out;
  }
          newId(wanted          )         {
    if (wanted !== undefined && wanted !== null && String(wanted).trim() !== "") {
      const id = String(wanted).trim();
      return this.rows.some((r) => r.id === id) ? fail(`Identifiant déjà utilisé : « ${id} ».`) : id;
    }
    let id        ; do { id = `r${++this.counter}`; } while (this.rows.some((r) => r.id === id));
    return id;
  }
  /** Colonnes déduites des clés des lignes quand aucune colonne n'a été définie. */
          inferColumns(sample                           )       {
    const keys           = [];
    for (const r of sample.slice(0, 50)) for (const k of Object.keys(r)) if (k !== "id" && k !== "__id" && !keys.includes(k)) keys.push(k);
    this.columns = keys.slice(0, MAX_COLUMNS).map((k) => {
      const vals = sample.map((r) => r[k]).filter((v) => v !== null && v !== undefined && v !== "");
      let type               = "text";
      if (vals.length && vals.every((v) => typeof v === "number" || (typeof v === "string" && Number.isFinite(parseNumeric(v)) && /^[-+]?[\d\s.,]+$/.test(v)))) type = "number";
      else if (vals.length && vals.every((v) => typeof v === "boolean")) type = "boolean";
      else if (vals.length && vals.every((v) => typeof v === "string" && Number.isFinite(parseDateValue(v)))) type = "date";
      return { key: safeKey(k.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^[^\p{L}_]+/u, "") || "col"), label: prettify(k), type };
    });
  }

  // ── remplissage ──
  /** Remplace les données : tableau JSON d'objets, tableau JSON de tableaux (dans l'ordre des colonnes) ou tableau JS équivalent. */
  setRows(input                    )         {
    let data         ;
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
        return Object.fromEntries(this.columns.map((c, j) => [c.key, r[j]]))                           ;
      }
      return r && typeof r === "object" ? (r                           ) : fail(`Ligne ${i + 1} : un objet ou une liste est attendu.`);
    });
    if (!this.columns.length && objects.length) this.inferColumns(objects);
    return this.replaceRows(objects);
  }
  /** Remplace les données depuis un texte CSV ; si aucune colonne n'existe, la première ligne les nomme (entête obligatoire). */
  setCsv(text        , header = true)         {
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
          replaceRows(objects                           )         {
    const built             = []; const ids = new Set        (); let counter = 0;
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
  addRow(input                                     )         {
    if (!this.columns.length) fail("Définissez d'abord les colonnes (dt-colonnes).");
    if (this.rows.length >= MAX_ROWS) fail(`Trop de lignes (${MAX_ROWS} au plus).`);
    const obj = Array.isArray(input) ? Object.fromEntries(this.columns.map((c, i) => [c.key, input[i]])) : input;
    if (Array.isArray(input) && input.length > this.columns.length) fail(`Trop de valeurs : ${input.length} pour ${this.columns.length} colonnes.`);
    const id = this.newId((obj                           ).id);
    this.rows.push({ id, values: this.coerceRecord(obj                           ) });
    this.lastId = id; this.touch(); return id;
  }
  record(id        )           {
    const key = id.trim();
    return this.rows.find((r) => r.id === key) ?? (/^#\d+$/.test(key) ? this.rows[+key.slice(1) - 1] : undefined) ?? fail(`Ligne introuvable : « ${key} ».`);
  }
  setValue(id        , columnKey        , value         )       {
    const rec = this.record(id), col = this.column(columnKey);
    rec.values[col.key] = this.coerce(col, value); this.touch();
  }
  // ── édition à la souris ──
  canEdit(col          )          { return this.options.editable && !col.readonly && !this.loading; }
  /** Colonnes visibles et modifiables, dans l'ordre d'affichage. */
  editableColumns()             { return this.columns.filter((c) => !c.hidden && this.canEdit(c)); }
  startEdit(id        , columnKey        )          {
    const col = this.column(columnKey), rec = this.record(id);
    if (!this.canEdit(col)) return false;
    if (col.type === "boolean") return false; // une case booléenne se bascule d'un clic (toggleBoolean)
    this.editing = { id: rec.id, key: col.key }; this.touch(); return true;
  }
  cancelEdit()       { if (this.editing) { this.editing = null; this.touch(); } }
  /** Valide la saisie : conversion selon le type (erreur DataTableError, la cellule reste en édition). Retourne true si la valeur a changé. */
  commitEdit(raw        )          {
    if (!this.editing) return false;
    const rec = this.record(this.editing.id), col = this.column(this.editing.key);
    const next = this.coerce(col, raw.trim() === "" && col.type !== "text" && col.type !== "badge" ? null : raw);
    const previous = rec.values[col.key];
    this.editing = null;
    if (next === previous) { this.touch(); return false; }
    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;
  }
  toggleBoolean(id        , columnKey        )          {
    const col = this.column(columnKey), rec = this.record(id);
    if (col.type !== "boolean" || !this.canEdit(col)) return false;
    const previous = rec.values[col.key] === true, next = !previous;
    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;
  }
  /** Colonne modifiable voisine (Tab / Maj+Tab) : { id, key } de la cellule suivante, en passant à la ligne suivante de la page. */
  neighbourEditable(id        , columnKey        , step        )                                     {
    const cols = this.editableColumns().filter((c) => c.type !== "boolean"), rows = this.view().rows;
    let ci = cols.findIndex((c) => c.key === columnKey), ri = rows.findIndex((r) => r.id === id);
    if (ci < 0 || ri < 0) return null;
    ci += step;
    if (ci >= cols.length) { ci = 0; ri++; } else if (ci < 0) { ci = cols.length - 1; ri--; }
    return ri >= 0 && ri < rows.length ? { id: rows[ri].id, key: cols[ci].key } : null;
  }
  /** Valeur proposée dans le champ de saisie (nombre brut, date AAAA-MM-JJ, texte tel quel). */
  editorValue(col          , value         )         { return value === null || value === undefined ? "" : String(value); }
  /** Largeur d'une colonne en pixels (48 à 1200) ; 0 ou null : retour à la largeur automatique. */
  setColumnWidth(columnKey        , px               )       {
    const col = this.column(columnKey);
    if (px === null || px === 0) delete col.width;
    else { if (!Number.isFinite(px)) fail("Largeur : un nombre de pixels est attendu."); col.width = Math.round(Math.min(1200, Math.max(48, px))); }
    this.touch();
  }
  removeRow(id        )       {
    const rec = this.record(id);
    if (this.editing?.id === rec.id) this.editing = null;
    this.rows = this.rows.filter((r) => r !== rec); this.selected.delete(rec.id); this.clampPage(); this.touch();
  }
  removeSelected()         {
    const n = this.selected.size; this.rows = this.rows.filter((r) => !this.selected.has(r.id)); this.selected.clear(); this.clampPage(); this.touch(); return n;
  }
  clear()       { this.rows = []; this.selected.clear(); this.page = 0; this.lastId = ""; this.loading = false; this.touch(); }

  // ── vue : recherche, filtres, tri, pagination ──
  display(col          , value         )         {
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
          matchesFilter(col          , value         , filter        )          {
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
  filteredRows()             {
    const terms = norm(this.query).split(/\s+/).filter(Boolean);
    let list = this.rows.filter((r) => {
      for (const [key, f] of Object.entries(this.filters)) { const col = this.columns.find((c) => c.key === key); if (col && !this.matchesFilter(col, r.values[key], f)) return false; }
      if (!terms.length) return true;
      const hay = norm(this.columns.filter((c) => !c.hidden).map((c) => `${this.display(c, r.values[c.key])} ${r.values[c.key] ?? ""}`).join(" "));
      return terms.every((t) => hay.includes(t));
    });
    if (this.sort) {
      const col = this.columns.find((c) => c.key === this.sort .key);
      if (col) {
        const dir = this.sort.dir === "asc" ? 1 : -1;
        const keyOf = (r          )                         => {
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
          pageSizeValue()         { return this.options.pageSize > 0 ? this.options.pageSize : 0; }
  pageCount(filteredLength = this.filteredRows().length)         { const s = this.pageSizeValue(); return s ? Math.max(1, Math.ceil(filteredLength / s)) : 1; }
          clampPage()       { this.page = Math.min(Math.max(0, this.page), this.pageCount() - 1); }
  view()         {
    const all = this.filteredRows(), s = this.pageSizeValue(), pageCount = this.pageCount(all.length);
    const page = Math.min(Math.max(0, this.page), pageCount - 1);
    const rows = s ? all.slice(page * s, page * s + s) : all;
    return { rows, total: this.rows.length, filtered: all.length, page, pageCount, from: rows.length ? (s ? page * s : 0) + 1 : 0, to: (s ? page * s : 0) + rows.length };
  }
  setSort(key               , dir                 )       {
    if (key === null) this.sort = null;
    else {
      const col = this.column(key);
      if (col.sortable === false) fail(`La colonne « ${col.key} » n'est pas triable.`);
      this.sort = { key: col.key, dir: dir ?? (this.sort?.key === col.key && this.sort.dir === "asc" ? "desc" : "asc") };
    }
    this.page = 0; this.touch();
  }
  setQuery(text        )       { this.query = text.slice(0, 200); this.page = 0; this.touch(); }
  setFilter(key        , value        )       { const col = this.column(key); if (value.trim() === "") delete this.filters[col.key]; else this.filters[col.key] = value.slice(0, 200); this.page = 0; this.touch(); }
  clearFilters()       { this.filters = {}; this.query = ""; this.page = 0; this.touch(); }
  goToPage(n        )       { this.page = Math.min(Math.max(0, Math.floor(n)), this.pageCount() - 1); this.touch(); }
  setPageSize(n        )       { if (!Number.isInteger(n) || n < 0 || n > 1000) fail("Taille de page : un entier de 0 (tout afficher) à 1000."); this.options.pageSize = n; this.page = 0; this.touch(); }

  // ── sélection ──
  select(id        , on          )          {
    if (this.options.selection === "none") return false;
    const rec = this.record(id), was = this.selected.has(rec.id), next = on ?? !was;
    if (next === was && (this.options.selection === "multiple" || next)) return false;
    if (this.options.selection === "single") this.selected.clear();
    if (next) this.selected.add(rec.id); else this.selected.delete(rec.id);
    this.touch(); return true;
  }
  selectAll(on         )       {
    if (this.options.selection !== "multiple") { if (on) fail("Sélection multiple désactivée (dt-option \"T\" selection multiple)."); }
    if (on) for (const r of this.filteredRows()) this.selected.add(r.id); else this.selected.clear();
    this.touch();
  }
  /** Identifiants sélectionnés dans l'ordre d'affichage du tableau. */
  selectedIds()           { return this.rows.filter((r) => this.selected.has(r.id)).map((r) => r.id); }

  // ── agrégats ──
  aggregate(columnKey        , fn             , scope                     = "filtered")         {
    const col = this.column(columnKey);
    const list = scope === "all" ? this.rows : this.filteredRows();
    if (fn === "count") return list.filter((r) => r.values[col.key] !== null && r.values[col.key] !== undefined && r.values[col.key] !== "").length;
    if (col.type === "text" || col.type === "badge" || col.type === "boolean" || col.type === "date") return fail(`« ${fn} » demande une colonne numérique (la colonne « ${col.key} » est de type ${col.type}).`);
    const nums = list.map((r) => r.values[col.key]).filter((v)              => typeof v === "number" && Number.isFinite(v));
    if (!nums.length) return 0;
    switch (fn) {
      case "sum": return nums.reduce((a, b) => a + b, 0);
      case "avg": return nums.reduce((a, b) => a + b, 0) / nums.length;
      case "min": return Math.min(...nums);
      default: return Math.max(...nums);
    }
  }

  // ── export ──
  toRecords(scope                     = "filtered")                            {
    return (scope === "all" ? this.rows : this.filteredRows()).map((r) => ({ id: r.id, ...r.values }));
  }
  toJson(scope                     = "filtered")         { return JSON.stringify(this.toRecords(scope)); }
  toCsv(scope                     = "filtered", delimiter = ";")         {
    const cols = this.columns.filter((c) => !c.hidden);
    const lines = [cols.map((c) => csvCell(c.label, delimiter)).join(delimiter)];
    for (const r of scope === "all" ? this.rows : this.filteredRows()) lines.push(cols.map((c) => { const v = r.values[c.key]; return csvCell(v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "oui" : "non") : String(v), delimiter); }).join(delimiter));
    return lines.join("\r\n");
  }
}

// ───────────────────────────── opérations (commandes « dt-* ») ─────────────────────────────
const ORDER_WORDS                                 = { croissant: "asc", asc: "asc", ascending: "asc", "décroissant": "desc", decroissant: "desc", desc: "desc", descending: "desc" };
const AGG_WORDS                              = { somme: "sum", sum: "sum", total: "sum", moyenne: "avg", avg: "avg", average: "avg", moy: "avg", minimum: "min", min: "min", maximum: "max", max: "max", compter: "count", count: "count", nombre: "count" };
const DENSITY_WORDS                            = { compacte: "compact", compact: "compact", normale: "normal", normal: "normal", "confortable": "comfortable", "aeree": "comfortable", "aérée": "comfortable" };
const SELECTION_WORDS                                  = { aucune: "none", none: "none", non: "none", simple: "single", single: "single", une: "single", multiple: "multiple", plusieurs: "multiple" };
function flag(value        , label        )          {
  const b = parseBoolean(value);
  return b === null || value.trim() === "" ? fail(`${label} : valeur vrai/faux attendue (reçu « ${value} »).`) : b;
}

/** Opérations de commande : `op` et ses arguments (déjà évalués) → texte résultat éventuel. Toute erreur est une DataTableError. */
export function runDataTableOp(t           , op        , args          )                {
  const need = (n        ) => { if (args.length < n) fail("Arguments manquants pour cette commande."); };
  switch (op) {
    case "columns": need(1); t.setColumns(args[0]); return;
    case "fill": need(1); return String(t.setRows(args[0]));
    case "csv": { need(1); const header = args[1] === undefined ? true : flag(args[1], "Entête"); return String(t.setCsv(args[0], header)); }
    case "add": need(1); return t.addRow(args);
    case "add-object": { need(1); let o         ; try { o = JSON.parse(args[0]); } catch { return fail("Ligne : objet JSON invalide."); } if (!o || typeof o !== "object") return fail("Ligne : un objet JSON est attendu."); return t.addRow(o                           ); }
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
const esc = (v         )         => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]          ));
/** Couleur de badge : choisie dans la table de la colonne, sinon stable selon le texte (même valeur = même couleur). */
export function badgeColor(col          , value        )               {
  const mapped = col.badges?.[value] ?? Object.entries(col.badges ?? {}).find(([k]) => norm(k) === norm(value))?.[1];
  if (mapped) return mapped;
  const w = norm(value);
  if (/^(paye|payee|actif|active|termine|terminee|valide|validee|ok|disponible|en stock|livre|livree|accepte|accepte|done|paid|active|success)/.test(w)) return "green";
  if (/^(en attente|attente|en cours|pending|brouillon|partiel|a payer|a valider)|\b(faible|bas|low)\b/.test(w)) return "amber";
  if (/^(annule|annulee|refuse|refusee|rejete|erreur|echec|impaye|en retard|retard|rupture|bloque|inactif|cancel|failed|overdue)/.test(w)) return "red";
  let h = 0; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (["blue", "violet", "gray"]                  )[h % 3];
}
const alignOf = (col          )                              => col.align ?? (col.type === "number" || col.type === "currency" || col.type === "percent" ? "right" : col.type === "boolean" ? "center" : "left");

function cellHtml(t           , col          , value         )         {
  if (value === null || value === undefined || value === "") return `<span class="dt2-empty" aria-label="vide">—</span>`;
  const text = t.display(col, value);
  switch (col.type) {
    case "badge": return `<span class="dt2-badge dt2-badge--${badgeColor(col, String(value))}">${esc(text)}</span>`;
    case "boolean": return value === true ? `<span class="dt2-bool dt2-bool--yes" role="img" aria-label="Oui">✓</span>` : `<span class="dt2-bool dt2-bool--no" role="img" aria-label="Non">—</span>`;
    case "progress": { const pct = Math.round(Math.min(100, Math.max(0, Number(value)))); return `<span class="dt2-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(col.label)}"><span class="dt2-progress-bar" style="width:${pct}%"></span><span class="dt2-progress-text">${pct} %</span></span>`; }
    default: return esc(text);
  }
}

function editorHtml(t           , col          , value         , widgetId        )         {
  const listId = `dt-list-${widgetId}-${col.key}`;
  const type = col.type === "date" ? "date" : "text";
  const mode = col.type === "number" || col.type === "currency" || col.type === "percent" || col.type === "progress" ? ` inputmode="decimal"` : "";
  const options = col.type === "badge" ? [...new Set(t.rows.map((r) => r.values[col.key]).filter((v) => v !== null && v !== undefined && v !== "").map(String))].sort().slice(0, 50) : [];
  return `<input class="dt2-editor" type="${type}"${mode} data-dt-editor value="${esc(t.editorValue(col, value))}" aria-label="Modifier ${esc(col.label)}" autocomplete="off"${options.length ? ` list="${esc(listId)}"` : ""}>`
    + (options.length ? `<datalist id="${esc(listId)}">${options.map((o) => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : "");
}

                                  
                                                     
             
                                   
                 
                                            
                 
 
/** HTML complet du composant. Les attributs data-dt-* (sort, row, page, search, size, all, check) sont lus par le Studio. */
export function renderDataTable(t           , r                 )         {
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
    const sortable = c.sortable !== false, active = sortKey === c.key, dir = active ? t.sort .dir : null;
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

  let body        ;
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
        let inner        ;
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


/** Script à publier (datatable.js) : moteur + activation des tableaux de la page. */
export const DATATABLE_CLIENT_JS = "/* BERKIOS GRAPHIC — DataTable du site web (généré). */\n(function () {\n\"use strict\";\n// BERKIOS GRAPHIC v0.7.307 — composant « DataTable » (tableau de données moderne, rempli par le code).\n//\n// Module pur : sans DOM, sans eval. Il contient\n//   • le modèle de données (colonnes typées, lignes identifiées, tri, recherche, filtres, pagination, sélection, agrégats) ;\n//   • les opérations appelées par les commandes BERKIOS CODE « dt-* » (voir runDataTableOp) ;\n//   • le rendu HTML (renderDataTable) : les événements sont branchés par le Studio (aperçu) via les attributs data-dt-*.\n//\n// Convention : toutes les valeurs affichées sont échappées ; les nombres et les dates sont formatés selon la langue (fr-FR par défaut).\n\nclass DataTableError extends Error {}\nconst fail = (message        )        => { throw new DataTableError(message); };\n\n// ───────────────────────────── types ─────────────────────────────\n                                                                                                                  \n                                                             \n                                                             \n                                                                  \n                                                                                  \n\n                           \n              \n                \n                     \n                                      \n                                                                                 \n                 \n                     \n                                                         \n                    \n                                                              \n                    \n                                                                                                                       \n                                        \n                   \n                                                                                                              \n                     \n \n                                                                         \n                            \n                   \n                     \n                     \n                             \n                      \n                                             \n                   \n                        \n                    \n                 \n                                                          \n                      \n                                                                                                                      \n                    \n                                                                         \n                     \n \n                                                                                                                                        \n\nconst DEFAULT_OPTIONS            = {\n  striped: true, hoverable: true, density: \"normal\", selection: \"none\", searchable: true, pageSize: 10, stickyHeader: true,\n  emptyText: \"Aucune donnée à afficher.\", locale: \"fr-FR\", rowNumbers: false, editable: false, resizable: true,\n};\nconst MAX_ROWS = 100000;\nconst MAX_COLUMNS = 100;\nconst PAGE_SIZES = [5, 10, 25, 50, 100];\n\n// ───────────────────────────── vocabulaire (français + anglais) ─────────────────────────────\nconst TYPE_WORDS                               = {\n  texte: \"text\", text: \"text\", string: \"text\",\n  nombre: \"number\", number: \"number\", entier: \"number\", decimal: \"number\", \"décimal\": \"number\", int: \"number\", float: \"number\",\n  monnaie: \"currency\", devise: \"currency\", currency: \"currency\", montant: \"currency\", prix: \"currency\",\n  pourcentage: \"percent\", pourcent: \"percent\", percent: \"percent\", \"%\": \"percent\",\n  date: \"date\", jour: \"date\",\n  booleen: \"boolean\", \"booléen\": \"boolean\", boolean: \"boolean\", bool: \"boolean\", \"vrai-faux\": \"boolean\", case: \"boolean\",\n  badge: \"badge\", etiquette: \"badge\", \"étiquette\": \"badge\", statut: \"badge\", status: \"badge\",\n  progression: \"progress\", progress: \"progress\", barre: \"progress\",\n};\nconst COLOR_WORDS                               = {\n  vert: \"green\", green: \"green\", orange: \"amber\", ambre: \"amber\", amber: \"amber\", jaune: \"amber\", yellow: \"amber\",\n  rouge: \"red\", red: \"red\", bleu: \"blue\", blue: \"blue\", violet: \"violet\", purple: \"violet\", gris: \"gray\", gray: \"gray\", grey: \"gray\",\n};\nconst TRUE_WORDS = new Set([\"true\", \"vrai\", \"oui\", \"yes\", \"1\", \"on\", \"x\", \"✓\", \"✔\"]);\nconst FALSE_WORDS = new Set([\"false\", \"faux\", \"non\", \"no\", \"0\", \"off\", \"\"]);\nconst norm = (s         )         => String(s ?? \"\").normalize(\"NFD\").replace(/[̀-ͯ]/g, \"\").toLocaleLowerCase(\"fr\").trim();\n\nfunction parseType(word        )               {\n  return TYPE_WORDS[norm(word)] ?? fail(`Type de colonne inconnu : « ${word.trim()} ». Types : texte, nombre, monnaie, pourcentage, date, booleen, badge, progression.`);\n}\nfunction parseBoolean(value         )                 {\n  if (typeof value === \"boolean\") return value;\n  if (typeof value === \"number\") return value !== 0;\n  const w = norm(value);\n  if (TRUE_WORDS.has(w)) return true;\n  if (FALSE_WORDS.has(w)) return false;\n  return null;\n}\n/** Nombre depuis un texte « 1 234,5 » / « 1234.5 » / « 12 % » ; NaN si impossible. */\nfunction parseNumeric(value         )         {\n  if (typeof value === \"number\") return value;\n  if (typeof value === \"boolean\") return value ? 1 : 0;\n  const t = String(value ?? \"\").replace(/[\\s  ]/g, \"\").replace(/%$/, \"\").replace(\",\", \".\");\n  return t === \"\" ? NaN : Number(t);\n}\n/** Date locale AAAA-MM-JJ[ HH:mm] ou JJ/MM/AAAA → millisecondes ; NaN si impossible. */\nfunction parseDateValue(value         )         {\n  if (value instanceof Date) return value.getTime();\n  const t = String(value ?? \"\").trim();\n  let m = /^(\\d{4})-(\\d{2})-(\\d{2})(?:[T ](\\d{2}):(\\d{2})(?::(\\d{2}))?)?/.exec(t);\n  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)).getTime();\n  m = /^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/.exec(t);\n  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();\n  return NaN;\n}\n\nconst prettify = (key        )         => {\n  const t = key.replace(/[_-]+/g, \" \").replace(/([a-zà-ÿ])([A-Z])/g, \"$1 $2\").trim();\n  return t ? t[0].toLocaleUpperCase(\"fr\") + t.slice(1) : key;\n};\nconst KEY_RE = /^[\\p{L}_][\\p{L}\\p{N}_-]*$/u;\nconst safeKey = (raw        )         => {\n  const k = raw.trim();\n  if (!k) return fail(\"Une colonne doit avoir un nom.\");\n  if (k === \"__proto__\" || k === \"constructor\" || k === \"prototype\") return fail(`Nom de colonne interdit : « ${k} ».`);\n  return KEY_RE.test(k) ? k : fail(`Nom de colonne invalide : « ${k} » (lettres, chiffres, _ et - ; commence par une lettre).`);\n};\n\n/**\n * Colonnes depuis un texte « cle:Libellé:type:option, … » (une colonne par virgule ou par ligne) ou un tableau JSON.\n *   ref:Référence, produit:Produit, prix:Prix:monnaie:EUR, stock:Stock:nombre:0, etat:Statut:badge, dispo:Dispo:booleen\n * Option : devise (monnaie) ou nombre de décimales (nombre, pourcentage, monnaie : « prix:Prix:monnaie:EUR:0 »).\n * Préfixe « > » / « < » / « = » sur le libellé : alignement à droite / gauche / centré (« >Stock »).\n */\nfunction parseColumns(input                    )             {\n  let raw           ;\n  if (Array.isArray(input)) raw = input;\n  else {\n    const text = String(input ?? \"\").trim();\n    if (text === \"\") return [];\n    if (text.startsWith(\"[\")) { try { raw = JSON.parse(text)             ; } catch { return fail(\"Colonnes : JSON invalide.\"); } if (!Array.isArray(raw)) return fail(\"Colonnes : un tableau JSON est attendu.\"); }\n    else raw = text.split(/[\\n,]/).map((s) => s.trim()).filter(Boolean);\n  }\n  if (raw.length > MAX_COLUMNS) fail(`Trop de colonnes (${MAX_COLUMNS} au plus).`);\n  const seen = new Set        ();\n  return raw.map((entry)           => {\n    let col          ;\n    if (typeof entry === \"string\") {\n      const [k, l, t, o1, o2] = entry.split(\":\").map((s) => s.trim());\n      const key = safeKey(k);\n      let label = l || prettify(key), align                   ;\n      if (/^[<>=]/.test(label)) { align = label[0] === \">\" ? \"right\" : label[0] === \"<\" ? \"left\" : \"center\"; label = label.slice(1).trim() || prettify(key); }\n      col = { key, label, type: t ? parseType(t) : \"text\" };\n      if (align) col.align = align;\n      if (col.type === \"currency\") { if (o1 && /^[A-Za-z]{3}$/.test(o1)) col.currency = o1.toUpperCase(); else if (o1 && /^\\d+$/.test(o1)) col.decimals = +o1; if (o2 && /^\\d+$/.test(o2)) col.decimals = +o2; }\n      else if ((col.type === \"number\" || col.type === \"percent\") && o1 && /^\\d+$/.test(o1)) col.decimals = +o1;\n    } else if (entry && typeof entry === \"object\") {\n      const e = entry                           ;\n      const key = safeKey(String(e.key ?? e.cle ?? e.name ?? e.nom ?? \"\"));\n      col = { key, label: String(e.label ?? e.libelle ?? e[\"libellé\"] ?? prettify(key)), type: e.type === undefined ? \"text\" : parseType(String(e.type)) };\n      const align = norm(e.align ?? e.alignement);\n      if ([\"left\", \"gauche\"].includes(align)) col.align = \"left\"; else if ([\"right\", \"droite\"].includes(align)) col.align = \"right\"; else if ([\"center\", \"centre\"].includes(align)) col.align = \"center\";\n      const width = Number(e.width ?? e.largeur); if (Number.isFinite(width) && width >= 40 && width <= 1200) col.width = Math.round(width);\n      if (e.sortable === false || e.triable === false) col.sortable = false;\n      const dec = Number(e.decimals ?? e.decimales ?? e[\"décimales\"]); if (e.decimals !== undefined || e.decimales !== undefined || e[\"décimales\"] !== undefined) { if (Number.isInteger(dec) && dec >= 0 && dec <= 10) col.decimals = dec; }\n      const cur = String(e.currency ?? e.devise ?? \"\"); if (/^[A-Za-z]{3}$/.test(cur)) col.currency = cur.toUpperCase();\n      if (e.readonly === true || e.lectureSeule === true || e[\"lecture-seule\"] === true) col.readonly = true;\n      if (e.hidden === true || e.masquee === true || e[\"masquée\"] === true) col.hidden = true;\n      const badges = e.badges ?? e.couleurs;\n      if (badges && typeof badges === \"object\") {\n        col.badges = {};\n        for (const [value, color] of Object.entries(badges                           )) { const c = COLOR_WORDS[norm(color)]; if (c) col.badges[value] = c; }\n      }\n    } else return fail(\"Colonne invalide : un texte « cle:Libellé:type » ou un objet est attendu.\");\n    if (col.label.length > 80) col.label = col.label.slice(0, 80);\n    if (seen.has(col.key)) fail(`Colonne en double : « ${col.key} ».`);\n    seen.add(col.key);\n    return col;\n  });\n}\n\n// ───────────────────────────── CSV ─────────────────────────────\n/** Lit un texte CSV (guillemets, séparateur « ; » « , » tabulation ou « | » détecté, fins de ligne \\n ou \\r\\n). */\nfunction parseCsv(text        , delimiter         )             {\n  const src = text.replace(/^﻿/, \"\");\n  if (src.trim() === \"\") return [];\n  const first = src.split(/\\r?\\n/, 1)[0];\n  const counts = [\";\", \"\\t\", \"|\", \",\"].map((d) => ({ d, n: first.split(d).length - 1 }));\n  const best = counts.reduce((a, b) => (b.n > a.n ? b : a));\n  const delim = delimiter ?? (best.n > 0 ? best.d : \",\");\n  const rows             = []; let row           = [], cell = \"\", quoted = false;\n  for (let i = 0; i < src.length; i++) {\n    const ch = src[i];\n    if (quoted) {\n      if (ch === '\"') { if (src[i + 1] === '\"') { cell += '\"'; i++; } else quoted = false; } else cell += ch;\n    } else if (ch === '\"' && cell === \"\") quoted = true;\n    else if (ch === delim) { row.push(cell); cell = \"\"; }\n    else if (ch === \"\\n\" || ch === \"\\r\") { if (ch === \"\\r\" && src[i + 1] === \"\\n\") i++; row.push(cell); cell = \"\"; if (row.length > 1 || row[0] !== \"\") rows.push(row); row = []; }\n    else cell += ch;\n  }\n  if (quoted) fail(\"CSV : guillemet non fermé.\");\n  row.push(cell); if (row.length > 1 || row[0] !== \"\") rows.push(row);\n  if (rows.length > MAX_ROWS + 1) fail(`Trop de lignes (${MAX_ROWS} au plus).`);\n  return rows;\n}\nconst csvCell = (value        , delim        )         => (/[\"\\r\\n]/.test(value) || value.includes(delim) ? `\"${value.replace(/\"/g, '\"\"')}\"` : value);\n\n// ───────────────────────────── tableau ─────────────────────────────\nclass DataTable {\n  columns             = [];\n  options           ;\n  rows             = [];\n  query = \"\";\n  sort                                              = null;\n  filters                         = {};\n  page = 0;\n  selected = new Set        ();\n  loading = false;\n  /** Pied de tableau : agrégat affiché sous chaque colonne. */\n  footer                              = {};\n  lastId = \"\";\n  /** Cellule en cours de modification (rendue comme champ de saisie). */\n  editing                                     = null;\n  /** Dernière modification de cellule faite à la souris ou au clavier : lue par le code avec dt-derniere-modification. */\n  lastEdit                                                                           = null;\n  /** Message d'erreur de configuration (colonnes ou données initiales invalides), affiché au-dessus du tableau. */\n  notice = \"\";\n          counter = 0;\n  /** Incrémenté à chaque modification des données ou de la vue (sert à détecter un changement). */\n  revision = 0;\n\n  constructor(options                     = {}) { this.options = { ...DEFAULT_OPTIONS, ...options }; }\n\n  // ── colonnes ──\n  setColumns(input                    )       {\n    this.columns = parseColumns(input);\n    this.sort = null; this.filters = {}; this.footer = {}; this.page = 0;\n    this.rows = this.rows.map((r) => ({ id: r.id, values: this.coerceRecord(r.values) }));\n    this.touch();\n  }\n  column(key        )           {\n    const k = norm(key);\n    const byKey = this.columns.find((c) => norm(c.key) === k) ?? this.columns.find((c) => norm(c.label) === k);\n    if (byKey) return byKey;\n    if (/^\\d+$/.test(key.trim())) { const c = this.columns[+key.trim() - 1]; if (c) return c; }\n    return fail(`Colonne introuvable : « ${key.trim()} ». Colonnes : ${this.columns.map((c) => c.key).join(\", \") || \"(aucune — utilisez dt-colonnes)\"}.`);\n  }\n          touch()       { this.revision++; }\n\n  // ── valeurs ──\n  coerce(col          , value         )          {\n    if (value === null || value === undefined) return null;\n    switch (col.type) {\n      case \"number\": case \"currency\": case \"percent\": case \"progress\": {\n        if (typeof value === \"string\" && value.trim() === \"\") return null;\n        const n = parseNumeric(value); return Number.isFinite(n) ? n : fail(`« ${String(value)} » n'est pas un nombre (colonne ${col.key}).`);\n      }\n      case \"boolean\": { const b = parseBoolean(value); return b === null ? fail(`« ${String(value)} » n'est pas un booléen (colonne ${col.key}) : vrai/faux, oui/non.`) : b; }\n      case \"date\": {\n        if (typeof value === \"string\" && value.trim() === \"\") return null;\n        const ms = parseDateValue(value); if (!Number.isFinite(ms)) return fail(`« ${String(value)} » n'est pas une date (colonne ${col.key}) : AAAA-MM-JJ ou JJ/MM/AAAA.`);\n        const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, \"0\")}-${String(d.getDate()).padStart(2, \"0\")}`;\n      }\n      default: return typeof value === \"object\" ? JSON.stringify(value) : String(value);\n    }\n  }\n          coerceRecord(values                         )                          {\n    const out                          = {};\n    for (const col of this.columns) out[col.key] = this.coerce(col, values[col.key]);\n    return out;\n  }\n          newId(wanted          )         {\n    if (wanted !== undefined && wanted !== null && String(wanted).trim() !== \"\") {\n      const id = String(wanted).trim();\n      return this.rows.some((r) => r.id === id) ? fail(`Identifiant déjà utilisé : « ${id} ».`) : id;\n    }\n    let id        ; do { id = `r${++this.counter}`; } while (this.rows.some((r) => r.id === id));\n    return id;\n  }\n  /** Colonnes déduites des clés des lignes quand aucune colonne n'a été définie. */\n          inferColumns(sample                           )       {\n    const keys           = [];\n    for (const r of sample.slice(0, 50)) for (const k of Object.keys(r)) if (k !== \"id\" && k !== \"__id\" && !keys.includes(k)) keys.push(k);\n    this.columns = keys.slice(0, MAX_COLUMNS).map((k) => {\n      const vals = sample.map((r) => r[k]).filter((v) => v !== null && v !== undefined && v !== \"\");\n      let type               = \"text\";\n      if (vals.length && vals.every((v) => typeof v === \"number\" || (typeof v === \"string\" && Number.isFinite(parseNumeric(v)) && /^[-+]?[\\d\\s.,]+$/.test(v)))) type = \"number\";\n      else if (vals.length && vals.every((v) => typeof v === \"boolean\")) type = \"boolean\";\n      else if (vals.length && vals.every((v) => typeof v === \"string\" && Number.isFinite(parseDateValue(v)))) type = \"date\";\n      return { key: safeKey(k.replace(/[^\\p{L}\\p{N}_-]+/gu, \"_\").replace(/^[^\\p{L}_]+/u, \"\") || \"col\"), label: prettify(k), type };\n    });\n  }\n\n  // ── remplissage ──\n  /** Remplace les données : tableau JSON d'objets, tableau JSON de tableaux (dans l'ordre des colonnes) ou tableau JS équivalent. */\n  setRows(input                    )         {\n    let data         ;\n    if (typeof input === \"string\") {\n      const t = input.trim();\n      if (t === \"\") data = [];\n      else { try { data = JSON.parse(t); } catch { return fail(\"Données : JSON invalide (attendu : [ {\\\"colonne\\\": valeur}, … ] ou [ [valeur, …], … ]).\"); } }\n    } else data = input;\n    if (!Array.isArray(data)) return fail(\"Données : un tableau JSON est attendu.\");\n    if (data.length > MAX_ROWS) fail(`Trop de lignes (${MAX_ROWS} au plus).`);\n    const objects = data.map((r, i) => {\n      if (Array.isArray(r)) {\n        if (!this.columns.length) fail(`Ligne ${i + 1} : définissez d'abord les colonnes (dt-colonnes) pour remplir avec des listes.`);\n        return Object.fromEntries(this.columns.map((c, j) => [c.key, r[j]]))                           ;\n      }\n      return r && typeof r === \"object\" ? (r                           ) : fail(`Ligne ${i + 1} : un objet ou une liste est attendu.`);\n    });\n    if (!this.columns.length && objects.length) this.inferColumns(objects);\n    return this.replaceRows(objects);\n  }\n  /** Remplace les données depuis un texte CSV ; si aucune colonne n'existe, la première ligne les nomme (entête obligatoire). */\n  setCsv(text        , header = true)         {\n    const table = parseCsv(text);\n    if (!table.length) return this.replaceRows([]);\n    let body = table;\n    if (!this.columns.length) {\n      if (!header) fail(\"CSV : définissez les colonnes (dt-colonnes) ou fournissez une ligne d'entête.\");\n      this.columns = parseColumns(table[0].map((h) => `${safeKey(h.replace(/[^\\p{L}\\p{N}_-]+/gu, \"_\").replace(/^[^\\p{L}_]+/u, \"\") || \"col\")}:${h.trim().replace(/[:,]/g, \" \")}`));\n      body = table.slice(1);\n      // types déduits des valeurs\n      const objs = body.map((r) => Object.fromEntries(this.columns.map((c, j) => [c.key, r[j] ?? \"\"])));\n      const inferred = (() => { const m = new DataTable(); m.inferColumns(objs); return m.columns; })();\n      this.columns.forEach((c, i) => { if (inferred[i]) c.type = inferred[i].type; });\n    } else if (header) body = table.slice(1);\n    return this.replaceRows(body.map((r) => Object.fromEntries(this.columns.map((c, j) => [c.key, r[j] ?? \"\"]))));\n  }\n          replaceRows(objects                           )         {\n    const built             = []; const ids = new Set        (); let counter = 0;\n    for (const o of objects) {\n      let id = o.id ?? o.__id;\n      if (id === undefined || id === null || String(id).trim() === \"\") { do { id = `r${++counter}`; } while (ids.has(String(id))); }\n      const sid = String(id).trim();\n      if (ids.has(sid)) fail(`Identifiant en double : « ${sid} ».`);\n      ids.add(sid);\n      built.push({ id: sid, values: this.coerceRecord(o) });\n    }\n    this.rows = built; this.counter = counter; this.selected.clear(); this.page = 0; this.lastId = built.length ? built[built.length - 1].id : \"\"; this.loading = false;\n    this.touch(); return built.length;\n  }\n  /** Ajoute une ligne : valeurs dans l'ordre des colonnes, ou objet { colonne: valeur }. Retourne l'identifiant. */\n  addRow(input                                     )         {\n    if (!this.columns.length) fail(\"Définissez d'abord les colonnes (dt-colonnes).\");\n    if (this.rows.length >= MAX_ROWS) fail(`Trop de lignes (${MAX_ROWS} au plus).`);\n    const obj = Array.isArray(input) ? Object.fromEntries(this.columns.map((c, i) => [c.key, input[i]])) : input;\n    if (Array.isArray(input) && input.length > this.columns.length) fail(`Trop de valeurs : ${input.length} pour ${this.columns.length} colonnes.`);\n    const id = this.newId((obj                           ).id);\n    this.rows.push({ id, values: this.coerceRecord(obj                           ) });\n    this.lastId = id; this.touch(); return id;\n  }\n  record(id        )           {\n    const key = id.trim();\n    return this.rows.find((r) => r.id === key) ?? (/^#\\d+$/.test(key) ? this.rows[+key.slice(1) - 1] : undefined) ?? fail(`Ligne introuvable : « ${key} ».`);\n  }\n  setValue(id        , columnKey        , value         )       {\n    const rec = this.record(id), col = this.column(columnKey);\n    rec.values[col.key] = this.coerce(col, value); this.touch();\n  }\n  // ── édition à la souris ──\n  canEdit(col          )          { return this.options.editable && !col.readonly && !this.loading; }\n  /** Colonnes visibles et modifiables, dans l'ordre d'affichage. */\n  editableColumns()             { return this.columns.filter((c) => !c.hidden && this.canEdit(c)); }\n  startEdit(id        , columnKey        )          {\n    const col = this.column(columnKey), rec = this.record(id);\n    if (!this.canEdit(col)) return false;\n    if (col.type === \"boolean\") return false; // une case booléenne se bascule d'un clic (toggleBoolean)\n    this.editing = { id: rec.id, key: col.key }; this.touch(); return true;\n  }\n  cancelEdit()       { if (this.editing) { this.editing = null; this.touch(); } }\n  /** Valide la saisie : conversion selon le type (erreur DataTableError, la cellule reste en édition). Retourne true si la valeur a changé. */\n  commitEdit(raw        )          {\n    if (!this.editing) return false;\n    const rec = this.record(this.editing.id), col = this.column(this.editing.key);\n    const next = this.coerce(col, raw.trim() === \"\" && col.type !== \"text\" && col.type !== \"badge\" ? null : raw);\n    const previous = rec.values[col.key];\n    this.editing = null;\n    if (next === previous) { this.touch(); return false; }\n    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;\n  }\n  toggleBoolean(id        , columnKey        )          {\n    const col = this.column(columnKey), rec = this.record(id);\n    if (col.type !== \"boolean\" || !this.canEdit(col)) return false;\n    const previous = rec.values[col.key] === true, next = !previous;\n    rec.values[col.key] = next; this.lastEdit = { id: rec.id, column: col.key, value: next, previous }; this.touch(); return true;\n  }\n  /** Colonne modifiable voisine (Tab / Maj+Tab) : { id, key } de la cellule suivante, en passant à la ligne suivante de la page. */\n  neighbourEditable(id        , columnKey        , step        )                                     {\n    const cols = this.editableColumns().filter((c) => c.type !== \"boolean\"), rows = this.view().rows;\n    let ci = cols.findIndex((c) => c.key === columnKey), ri = rows.findIndex((r) => r.id === id);\n    if (ci < 0 || ri < 0) return null;\n    ci += step;\n    if (ci >= cols.length) { ci = 0; ri++; } else if (ci < 0) { ci = cols.length - 1; ri--; }\n    return ri >= 0 && ri < rows.length ? { id: rows[ri].id, key: cols[ci].key } : null;\n  }\n  /** Valeur proposée dans le champ de saisie (nombre brut, date AAAA-MM-JJ, texte tel quel). */\n  editorValue(col          , value         )         { return value === null || value === undefined ? \"\" : String(value); }\n  /** Largeur d'une colonne en pixels (48 à 1200) ; 0 ou null : retour à la largeur automatique. */\n  setColumnWidth(columnKey        , px               )       {\n    const col = this.column(columnKey);\n    if (px === null || px === 0) delete col.width;\n    else { if (!Number.isFinite(px)) fail(\"Largeur : un nombre de pixels est attendu.\"); col.width = Math.round(Math.min(1200, Math.max(48, px))); }\n    this.touch();\n  }\n  removeRow(id        )       {\n    const rec = this.record(id);\n    if (this.editing?.id === rec.id) this.editing = null;\n    this.rows = this.rows.filter((r) => r !== rec); this.selected.delete(rec.id); this.clampPage(); this.touch();\n  }\n  removeSelected()         {\n    const n = this.selected.size; this.rows = this.rows.filter((r) => !this.selected.has(r.id)); this.selected.clear(); this.clampPage(); this.touch(); return n;\n  }\n  clear()       { this.rows = []; this.selected.clear(); this.page = 0; this.lastId = \"\"; this.loading = false; this.touch(); }\n\n  // ── vue : recherche, filtres, tri, pagination ──\n  display(col          , value         )         {\n    if (value === null || value === undefined || value === \"\") return \"\";\n    const loc = this.options.locale;\n    try {\n      switch (col.type) {\n        case \"number\": return new Intl.NumberFormat(loc, col.decimals === undefined ? { maximumFractionDigits: 6 } : { minimumFractionDigits: col.decimals, maximumFractionDigits: col.decimals }).format(Number(value));\n        case \"currency\": {\n          const d = col.decimals;\n          return new Intl.NumberFormat(loc, { style: \"currency\", currency: col.currency || \"EUR\", ...(d === undefined ? {} : { minimumFractionDigits: d, maximumFractionDigits: d }) }).format(Number(value));\n        }\n        case \"percent\": return `${new Intl.NumberFormat(loc, col.decimals === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: col.decimals, maximumFractionDigits: col.decimals }).format(Number(value))} %`;\n        case \"progress\": return `${Math.round(Math.min(100, Math.max(0, Number(value))))} %`;\n        case \"date\": { const ms = parseDateValue(value); return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(loc, { day: \"2-digit\", month: \"2-digit\", year: \"numeric\" }) : String(value); }\n        case \"boolean\": return value === true ? \"Oui\" : \"Non\";\n        default: return String(value);\n      }\n    } catch { return String(value); }\n  }\n          matchesFilter(col          , value         , filter        )          {\n    const f = filter.trim(); if (f === \"\") return true;\n    if (col.type === \"number\" || col.type === \"currency\" || col.type === \"percent\" || col.type === \"progress\") {\n      const m = /^(>=|<=|!=|<>|>|<|=)\\s*(.+)$/.exec(f);\n      if (m) {\n        const x = Number(value), y = parseNumeric(m[2]);\n        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;\n        return m[1] === \">\" ? x > y : m[1] === \"<\" ? x < y : m[1] === \">=\" ? x >= y : m[1] === \"<=\" ? x <= y : m[1] === \"=\" ? x === y : x !== y;\n      }\n    }\n    if (col.type === \"boolean\") { const b = parseBoolean(f); if (b !== null) return value === b; }\n    const hay = norm(`${this.display(col, value)} ${value ?? \"\"}`);\n    return hay.includes(norm(f));\n  }\n  /** Lignes après recherche et filtres, avant pagination, dans l'ordre de tri. */\n  filteredRows()             {\n    const terms = norm(this.query).split(/\\s+/).filter(Boolean);\n    let list = this.rows.filter((r) => {\n      for (const [key, f] of Object.entries(this.filters)) { const col = this.columns.find((c) => c.key === key); if (col && !this.matchesFilter(col, r.values[key], f)) return false; }\n      if (!terms.length) return true;\n      const hay = norm(this.columns.filter((c) => !c.hidden).map((c) => `${this.display(c, r.values[c.key])} ${r.values[c.key] ?? \"\"}`).join(\" \"));\n      return terms.every((t) => hay.includes(t));\n    });\n    if (this.sort) {\n      const col = this.columns.find((c) => c.key === this.sort .key);\n      if (col) {\n        const dir = this.sort.dir === \"asc\" ? 1 : -1;\n        const keyOf = (r          )                         => {\n          const v = r.values[col.key]; if (v === null || v === undefined || v === \"\") return null;\n          if (col.type === \"date\") { const ms = parseDateValue(v); return Number.isFinite(ms) ? ms : null; }\n          if (col.type === \"boolean\") return v === true ? 1 : 0;\n          if (col.type === \"text\" || col.type === \"badge\") return String(v);\n          return Number(v);\n        };\n        const collator = new Intl.Collator(this.options.locale, { numeric: true, sensitivity: \"base\" });\n        list = list.map((r, i) => ({ r, i, k: keyOf(r) })).sort((a, b) => {\n          if (a.k === null && b.k === null) return a.i - b.i;\n          if (a.k === null) return 1; if (b.k === null) return -1; // les vides restent en bas quel que soit le sens\n          const c = typeof a.k === \"number\" && typeof b.k === \"number\" ? a.k - b.k : collator.compare(String(a.k), String(b.k));\n          return c !== 0 ? c * dir : a.i - b.i;\n        }).map((x) => x.r);\n      }\n    }\n    return list;\n  }\n          pageSizeValue()         { return this.options.pageSize > 0 ? this.options.pageSize : 0; }\n  pageCount(filteredLength = this.filteredRows().length)         { const s = this.pageSizeValue(); return s ? Math.max(1, Math.ceil(filteredLength / s)) : 1; }\n          clampPage()       { this.page = Math.min(Math.max(0, this.page), this.pageCount() - 1); }\n  view()         {\n    const all = this.filteredRows(), s = this.pageSizeValue(), pageCount = this.pageCount(all.length);\n    const page = Math.min(Math.max(0, this.page), pageCount - 1);\n    const rows = s ? all.slice(page * s, page * s + s) : all;\n    return { rows, total: this.rows.length, filtered: all.length, page, pageCount, from: rows.length ? (s ? page * s : 0) + 1 : 0, to: (s ? page * s : 0) + rows.length };\n  }\n  setSort(key               , dir                 )       {\n    if (key === null) this.sort = null;\n    else {\n      const col = this.column(key);\n      if (col.sortable === false) fail(`La colonne « ${col.key} » n'est pas triable.`);\n      this.sort = { key: col.key, dir: dir ?? (this.sort?.key === col.key && this.sort.dir === \"asc\" ? \"desc\" : \"asc\") };\n    }\n    this.page = 0; this.touch();\n  }\n  setQuery(text        )       { this.query = text.slice(0, 200); this.page = 0; this.touch(); }\n  setFilter(key        , value        )       { const col = this.column(key); if (value.trim() === \"\") delete this.filters[col.key]; else this.filters[col.key] = value.slice(0, 200); this.page = 0; this.touch(); }\n  clearFilters()       { this.filters = {}; this.query = \"\"; this.page = 0; this.touch(); }\n  goToPage(n        )       { this.page = Math.min(Math.max(0, Math.floor(n)), this.pageCount() - 1); this.touch(); }\n  setPageSize(n        )       { if (!Number.isInteger(n) || n < 0 || n > 1000) fail(\"Taille de page : un entier de 0 (tout afficher) à 1000.\"); this.options.pageSize = n; this.page = 0; this.touch(); }\n\n  // ── sélection ──\n  select(id        , on          )          {\n    if (this.options.selection === \"none\") return false;\n    const rec = this.record(id), was = this.selected.has(rec.id), next = on ?? !was;\n    if (next === was && (this.options.selection === \"multiple\" || next)) return false;\n    if (this.options.selection === \"single\") this.selected.clear();\n    if (next) this.selected.add(rec.id); else this.selected.delete(rec.id);\n    this.touch(); return true;\n  }\n  selectAll(on         )       {\n    if (this.options.selection !== \"multiple\") { if (on) fail(\"Sélection multiple désactivée (dt-option \\\"T\\\" selection multiple).\"); }\n    if (on) for (const r of this.filteredRows()) this.selected.add(r.id); else this.selected.clear();\n    this.touch();\n  }\n  /** Identifiants sélectionnés dans l'ordre d'affichage du tableau. */\n  selectedIds()           { return this.rows.filter((r) => this.selected.has(r.id)).map((r) => r.id); }\n\n  // ── agrégats ──\n  aggregate(columnKey        , fn             , scope                     = \"filtered\")         {\n    const col = this.column(columnKey);\n    const list = scope === \"all\" ? this.rows : this.filteredRows();\n    if (fn === \"count\") return list.filter((r) => r.values[col.key] !== null && r.values[col.key] !== undefined && r.values[col.key] !== \"\").length;\n    if (col.type === \"text\" || col.type === \"badge\" || col.type === \"boolean\" || col.type === \"date\") return fail(`« ${fn} » demande une colonne numérique (la colonne « ${col.key} » est de type ${col.type}).`);\n    const nums = list.map((r) => r.values[col.key]).filter((v)              => typeof v === \"number\" && Number.isFinite(v));\n    if (!nums.length) return 0;\n    switch (fn) {\n      case \"sum\": return nums.reduce((a, b) => a + b, 0);\n      case \"avg\": return nums.reduce((a, b) => a + b, 0) / nums.length;\n      case \"min\": return Math.min(...nums);\n      default: return Math.max(...nums);\n    }\n  }\n\n  // ── export ──\n  toRecords(scope                     = \"filtered\")                            {\n    return (scope === \"all\" ? this.rows : this.filteredRows()).map((r) => ({ id: r.id, ...r.values }));\n  }\n  toJson(scope                     = \"filtered\")         { return JSON.stringify(this.toRecords(scope)); }\n  toCsv(scope                     = \"filtered\", delimiter = \";\")         {\n    const cols = this.columns.filter((c) => !c.hidden);\n    const lines = [cols.map((c) => csvCell(c.label, delimiter)).join(delimiter)];\n    for (const r of scope === \"all\" ? this.rows : this.filteredRows()) lines.push(cols.map((c) => { const v = r.values[c.key]; return csvCell(v === null || v === undefined ? \"\" : typeof v === \"boolean\" ? (v ? \"oui\" : \"non\") : String(v), delimiter); }).join(delimiter));\n    return lines.join(\"\\r\\n\");\n  }\n}\n\n// ───────────────────────────── opérations (commandes « dt-* ») ─────────────────────────────\nconst ORDER_WORDS                                 = { croissant: \"asc\", asc: \"asc\", ascending: \"asc\", \"décroissant\": \"desc\", decroissant: \"desc\", desc: \"desc\", descending: \"desc\" };\nconst AGG_WORDS                              = { somme: \"sum\", sum: \"sum\", total: \"sum\", moyenne: \"avg\", avg: \"avg\", average: \"avg\", moy: \"avg\", minimum: \"min\", min: \"min\", maximum: \"max\", max: \"max\", compter: \"count\", count: \"count\", nombre: \"count\" };\nconst DENSITY_WORDS                            = { compacte: \"compact\", compact: \"compact\", normale: \"normal\", normal: \"normal\", \"confortable\": \"comfortable\", \"aeree\": \"comfortable\", \"aérée\": \"comfortable\" };\nconst SELECTION_WORDS                                  = { aucune: \"none\", none: \"none\", non: \"none\", simple: \"single\", single: \"single\", une: \"single\", multiple: \"multiple\", plusieurs: \"multiple\" };\nfunction flag(value        , label        )          {\n  const b = parseBoolean(value);\n  return b === null || value.trim() === \"\" ? fail(`${label} : valeur vrai/faux attendue (reçu « ${value} »).`) : b;\n}\n\n/** Opérations de commande : `op` et ses arguments (déjà évalués) → texte résultat éventuel. Toute erreur est une DataTableError. */\nfunction runDataTableOp(t           , op        , args          )                {\n  const need = (n        ) => { if (args.length < n) fail(\"Arguments manquants pour cette commande.\"); };\n  switch (op) {\n    case \"columns\": need(1); t.setColumns(args[0]); return;\n    case \"fill\": need(1); return String(t.setRows(args[0]));\n    case \"csv\": { need(1); const header = args[1] === undefined ? true : flag(args[1], \"Entête\"); return String(t.setCsv(args[0], header)); }\n    case \"add\": need(1); return t.addRow(args);\n    case \"add-object\": { need(1); let o         ; try { o = JSON.parse(args[0]); } catch { return fail(\"Ligne : objet JSON invalide.\"); } if (!o || typeof o !== \"object\") return fail(\"Ligne : un objet JSON est attendu.\"); return t.addRow(o                           ); }\n    case \"set\": need(3); t.setValue(args[0], args[1], args[2]); return;\n    case \"remove\": need(1); t.removeRow(args[0]); return;\n    case \"remove-selected\": return String(t.removeSelected());\n    case \"clear\": t.clear(); return;\n    case \"sort\": {\n      need(1);\n      const dir = args[1] === undefined || args[1] === \"\" ? undefined : (ORDER_WORDS[norm(args[1])] ?? fail(\"Ordre attendu : croissant ou decroissant.\"));\n      t.setSort(args[0], dir ?? \"asc\"); return;\n    }\n    case \"sort-clear\": t.setSort(null); return;\n    case \"search\": t.setQuery(args[0] ?? \"\"); return;\n    case \"filter\": need(2); t.setFilter(args[0], args[1]); return;\n    case \"filter-clear\": t.clearFilters(); return;\n    case \"page\": {\n      need(1); const w = norm(args[0]);\n      if ([\"suivante\", \"suivant\", \"next\"].includes(w)) t.goToPage(t.page + 1);\n      else if ([\"precedente\", \"precedent\", \"previous\", \"prev\"].includes(w)) t.goToPage(t.page - 1);\n      else if ([\"premiere\", \"premier\", \"first\"].includes(w)) t.goToPage(0);\n      else if ([\"derniere\", \"dernier\", \"last\"].includes(w)) t.goToPage(t.pageCount() - 1);\n      else { const n = Number(args[0]); if (!Number.isInteger(n) || n < 1) fail(\"Page : un numéro à partir de 1, ou suivante, precedente, premiere, derniere.\"); t.goToPage(n - 1); }\n      return;\n    }\n    case \"page-info\": { const v = t.view(); return `${v.page + 1}/${v.pageCount}`; }\n    case \"page-size\": need(1); t.setPageSize(Number(args[0])); return;\n    case \"select\": {\n      need(1); const w = norm(args[0]);\n      if ([\"tout\", \"toutes\", \"all\"].includes(w)) t.selectAll(true);\n      else if ([\"aucun\", \"aucune\", \"none\", \"rien\"].includes(w)) t.selectAll(false);\n      else { if (t.options.selection === \"none\") fail('La sélection est désactivée (dt-option \"T\" selection simple|multiple).'); t.select(args[0], args[1] === undefined ? true : flag(args[1], \"Sélection\")); }\n      return;\n    }\n    case \"selection\": return t.selectedIds().join(\",\");\n    case \"selection-value\": { need(1); const col = t.column(args[0]); const id = t.selectedIds()[0]; if (id === undefined) return \"\"; const v = t.record(id).values[col.key]; return v === null || v === undefined ? \"\" : String(v); }\n    case \"row\": { need(1); const r = t.record(args[0]); return JSON.stringify({ id: r.id, ...r.values }); }\n    case \"value\": { need(2); const v = t.record(args[0]).values[t.column(args[1]).key]; return v === null || v === undefined ? \"\" : String(v); }\n    case \"last-id\": return t.lastId;\n    case \"count\": {\n      const what = norm(args[0] ?? \"filtre\");\n      if ([\"total\", \"all\", \"tout\"].includes(what)) return String(t.rows.length);\n      if ([\"selection\", \"selectionnes\", \"selected\"].includes(what)) return String(t.selected.size);\n      if ([\"filtre\", \"filtrees\", \"filtered\", \"visible\"].includes(what)) return String(t.filteredRows().length);\n      return fail(\"Compter : total, filtre ou selection.\");\n    }\n    case \"calc\": {\n      need(2); const fn = AGG_WORDS[norm(args[1])] ?? fail(\"Calcul attendu : somme, moyenne, min, max ou compter.\");\n      const v = t.aggregate(args[0], fn, args[2] !== undefined && [\"total\", \"tout\", \"all\"].includes(norm(args[2])) ? \"all\" : \"filtered\");\n      return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12)));\n    }\n    case \"export\": {\n      const kind = norm(args[0] ?? \"csv\"), scope = args[1] !== undefined && [\"total\", \"tout\", \"all\"].includes(norm(args[1])) ? \"all\" : \"filtered\";\n      if (kind === \"csv\") return t.toCsv(scope);\n      if (kind === \"json\") return t.toJson(scope);\n      return fail(\"Format d'export attendu : csv ou json.\");\n    }\n    case \"option\": {\n      need(2); const name = norm(args[0]), v = args[1];\n      switch (name) {\n        case \"rayures\": case \"striped\": t.options.striped = flag(v, \"Rayures\"); break;\n        case \"survol\": case \"hover\": t.options.hoverable = flag(v, \"Survol\"); break;\n        case \"recherche\": case \"search\": t.options.searchable = flag(v, \"Recherche\"); break;\n        case \"entete-fixe\": case \"sticky\": t.options.stickyHeader = flag(v, \"Entête fixe\"); break;\n        case \"edition\": case \"editable\": t.options.editable = flag(v, \"Édition\"); if (!t.options.editable) t.editing = null; break;\n        case \"redimensionnement\": case \"resizable\": t.options.resizable = flag(v, \"Redimensionnement\"); break;\n        case \"numeros\": case \"numbers\": t.options.rowNumbers = flag(v, \"Numéros\"); break;\n        case \"densite\": case \"density\": t.options.density = DENSITY_WORDS[norm(v)] ?? fail(\"Densité attendue : compacte, normale ou confortable.\"); break;\n        case \"selection\": { const m = SELECTION_WORDS[norm(v)] ?? fail(\"Sélection attendue : aucune, simple ou multiple.\"); t.options.selection = m; if (m === \"none\") t.selected.clear(); else if (m === \"single\" && t.selected.size > 1) { const keep = t.selectedIds()[0]; t.selected.clear(); t.selected.add(keep); } break; }\n        case \"message-vide\": case \"empty\": t.options.emptyText = v.slice(0, 200); break;\n        case \"langue\": case \"locale\": if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(v)) fail(\"Langue attendue au format fr, fr-FR ou en-US.\"); t.options.locale = v; break;\n        default: return fail(`Option inconnue : « ${args[0]} ». Options : rayures, survol, recherche, entete-fixe, numeros, edition, redimensionnement, densite, selection, message-vide, langue.`);\n      }\n      t.revision++; return;\n    }\n    case \"loading\": { t.loading = args[0] === undefined ? true : flag(args[0], \"Chargement\"); t.revision++; return; }\n    case \"footer\": {\n      need(2); const col = t.column(args[0]), w = norm(args[1]);\n      if ([\"aucun\", \"aucune\", \"none\", \"non\"].includes(w)) delete t.footer[col.key];\n      else { const fn = AGG_WORDS[w] ?? fail(\"Pied attendu : somme, moyenne, min, max, compter ou aucun.\"); if (fn !== \"count\" && (col.type === \"text\" || col.type === \"badge\" || col.type === \"boolean\" || col.type === \"date\")) fail(`« ${w} » demande une colonne numérique.`); t.footer[col.key] = fn; }\n      t.revision++; return;\n    }\n    case \"has-column\": { need(1); try { t.column(args[0]); return \"1\"; } catch { return \"0\"; } }\n    case \"has-row\": { need(1); try { t.record(args[0]); return \"1\"; } catch { return \"0\"; } }\n    case \"column-width\": { need(2); const w = norm(args[1]); t.setColumnWidth(args[0], [\"auto\", \"automatique\", \"0\"].includes(w) ? null : parseNumeric(args[1])); return; }\n    case \"last-edit\": return t.lastEdit ? JSON.stringify({ id: t.lastEdit.id, column: t.lastEdit.column, value: t.lastEdit.value, previous: t.lastEdit.previous }) : \"\";\n    case \"last-edit-value\": { const e = t.lastEdit; if (!e) return \"\"; if (args[0] !== undefined && norm(args[0]) === \"json\") return runDataTableOp(t, \"last-edit\", []); const v = args[0] === undefined || norm(args[0]) === \"valeur\" || norm(args[0]) === \"value\" ? e.value : norm(args[0]) === \"avant\" || norm(args[0]) === \"previous\" ? e.previous : norm(args[0]) === \"ligne\" || norm(args[0]) === \"row\" ? e.id : norm(args[0]) === \"colonne\" || norm(args[0]) === \"column\" ? e.column : fail(\"Modification : valeur, avant, ligne ou colonne.\"); return v === null || v === undefined ? \"\" : String(v); }\n    case \"column-visible\": { need(2); t.column(args[0]).hidden = !flag(args[1], \"Visible\"); t.revision++; return; }\n    default: return fail(`Opération de tableau inconnue : ${op}.`);\n  }\n}\n\n// ───────────────────────────── rendu HTML ─────────────────────────────\nconst esc = (v         )         => String(v ?? \"\").replace(/[&<>\"']/g, (c) => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\", \"'\": \"&#39;\" }[c]          ));\n/** Couleur de badge : choisie dans la table de la colonne, sinon stable selon le texte (même valeur = même couleur). */\nfunction badgeColor(col          , value        )               {\n  const mapped = col.badges?.[value] ?? Object.entries(col.badges ?? {}).find(([k]) => norm(k) === norm(value))?.[1];\n  if (mapped) return mapped;\n  const w = norm(value);\n  if (/^(paye|payee|actif|active|termine|terminee|valide|validee|ok|disponible|en stock|livre|livree|accepte|accepte|done|paid|active|success)/.test(w)) return \"green\";\n  if (/^(en attente|attente|en cours|pending|brouillon|partiel|a payer|a valider)|\\b(faible|bas|low)\\b/.test(w)) return \"amber\";\n  if (/^(annule|annulee|refuse|refusee|rejete|erreur|echec|impaye|en retard|retard|rupture|bloque|inactif|cancel|failed|overdue)/.test(w)) return \"red\";\n  let h = 0; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;\n  return ([\"blue\", \"violet\", \"gray\"]                  )[h % 3];\n}\nconst alignOf = (col          )                              => col.align ?? (col.type === \"number\" || col.type === \"currency\" || col.type === \"percent\" ? \"right\" : col.type === \"boolean\" ? \"center\" : \"left\");\n\nfunction cellHtml(t           , col          , value         )         {\n  if (value === null || value === undefined || value === \"\") return `<span class=\"dt2-empty\" aria-label=\"vide\">—</span>`;\n  const text = t.display(col, value);\n  switch (col.type) {\n    case \"badge\": return `<span class=\"dt2-badge dt2-badge--${badgeColor(col, String(value))}\">${esc(text)}</span>`;\n    case \"boolean\": return value === true ? `<span class=\"dt2-bool dt2-bool--yes\" role=\"img\" aria-label=\"Oui\">✓</span>` : `<span class=\"dt2-bool dt2-bool--no\" role=\"img\" aria-label=\"Non\">—</span>`;\n    case \"progress\": { const pct = Math.round(Math.min(100, Math.max(0, Number(value)))); return `<span class=\"dt2-progress\" role=\"progressbar\" aria-valuemin=\"0\" aria-valuemax=\"100\" aria-valuenow=\"${pct}\" aria-label=\"${esc(col.label)}\"><span class=\"dt2-progress-bar\" style=\"width:${pct}%\"></span><span class=\"dt2-progress-text\">${pct} %</span></span>`; }\n    default: return esc(text);\n  }\n}\n\nfunction editorHtml(t           , col          , value         , widgetId        )         {\n  const listId = `dt-list-${widgetId}-${col.key}`;\n  const type = col.type === \"date\" ? \"date\" : \"text\";\n  const mode = col.type === \"number\" || col.type === \"currency\" || col.type === \"percent\" || col.type === \"progress\" ? ` inputmode=\"decimal\"` : \"\";\n  const options = col.type === \"badge\" ? [...new Set(t.rows.map((r) => r.values[col.key]).filter((v) => v !== null && v !== undefined && v !== \"\").map(String))].sort().slice(0, 50) : [];\n  return `<input class=\"dt2-editor\" type=\"${type}\"${mode} data-dt-editor value=\"${esc(t.editorValue(col, value))}\" aria-label=\"Modifier ${esc(col.label)}\" autocomplete=\"off\"${options.length ? ` list=\"${esc(listId)}\"` : \"\"}>`\n    + (options.length ? `<datalist id=\"${esc(listId)}\">${options.map((o) => `<option value=\"${esc(o)}\"></option>`).join(\"\")}</datalist>` : \"\");\n}\n\n                                  \n                                                     \n             \n                                   \n                 \n                                            \n                 \n \n/** HTML complet du composant. Les attributs data-dt-* (sort, row, page, search, size, all, check) sont lus par le Studio. */\nfunction renderDataTable(t           , r                 )         {\n  const v = t.view(), o = t.options;\n  const cols = t.columns.filter((c) => !c.hidden);\n  const multi = o.selection === \"multiple\", selectable = o.selection !== \"none\";\n  const sortKey = t.sort?.key;\n  const colspan = cols.length + (multi ? 1 : 0) + (o.rowNumbers ? 1 : 0);\n  const aria = esc(r.label || r.title || \"Tableau de données\");\n\n  const toolbar = o.searchable || t.selected.size > 0\n    ? `<div class=\"dt2-toolbar\">${o.searchable ? `<label class=\"dt2-search\"><span class=\"dt2-search-icon\" aria-hidden=\"true\">⌕</span><input type=\"search\" data-dt-search=\"${esc(r.id)}\" value=\"${esc(t.query)}\" placeholder=\"Rechercher…\" aria-label=\"Rechercher dans ${aria}\" autocomplete=\"off\"></label>` : \"\"}`\n      + `${Object.keys(t.filters).length ? `<button type=\"button\" class=\"dt2-chip\" data-dt-clear-filters=\"${esc(r.id)}\" title=\"Effacer les filtres\">${Object.keys(t.filters).length} filtre${Object.keys(t.filters).length > 1 ? \"s\" : \"\"} ✕</button>` : \"\"}`\n      + `<span class=\"dt2-grow\"></span>${t.selected.size ? `<span class=\"dt2-selected\" aria-live=\"polite\">${t.selected.size} sélectionnée${t.selected.size > 1 ? \"s\" : \"\"}</span>` : \"\"}</div>`\n    : \"\";\n\n  const head = cols.map((c) => {\n    const sortable = c.sortable !== false, active = sortKey === c.key, dir = active ? t.sort .dir : null;\n    const ariaSort = active ? (dir === \"asc\" ? \"ascending\" : \"descending\") : \"none\";\n    const label = sortable\n      ? `<button type=\"button\" class=\"dt2-sort${active ? \" is-active\" : \"\"}\" data-dt-sort=\"${esc(c.key)}\" title=\"Trier par ${esc(c.label)}\"><span class=\"dt2-th-label\">${esc(c.label)}</span><span class=\"dt2-arrow\" aria-hidden=\"true\">${dir === \"asc\" ? \"▲\" : dir === \"desc\" ? \"▼\" : \"↕\"}</span></button>`\n      : `<span class=\"dt2-th-label\">${esc(c.label)}</span>`;\n    const grip = o.resizable ? `<span class=\"dt2-resizer\" data-dt-resize=\"${esc(c.key)}\" role=\"separator\" aria-orientation=\"vertical\" aria-label=\"Redimensionner la colonne ${esc(c.label)}\" title=\"Glisser pour redimensionner (double-clic : largeur automatique)\"></span>` : \"\";\n    return `<th scope=\"col\" class=\"dt2-th dt2-${alignOf(c)}\" aria-sort=\"${ariaSort}\" data-dt-col=\"${esc(c.key)}\">${label}${grip}</th>`;\n  }).join(\"\");\n  const allOnPage = v.rows.length > 0 && v.rows.every((x) => t.selected.has(x.id));\n  const checkHead = multi ? `<th scope=\"col\" class=\"dt2-th dt2-check\"><input type=\"checkbox\" data-dt-all aria-label=\"Tout sélectionner\"${allOnPage ? \" checked\" : \"\"}></th>` : \"\";\n  const numHead = o.rowNumbers ? `<th scope=\"col\" class=\"dt2-th dt2-num-col\">#</th>` : \"\";\n\n  const sized = cols.some((c) => c.width);\n  const colgroup = sized\n    ? `<colgroup>${multi ? `<col style=\"width:44px\">` : \"\"}${o.rowNumbers ? `<col style=\"width:48px\">` : \"\"}${cols.map((c) => `<col${c.width ? ` style=\"width:${c.width}px\"` : \"\"}>`).join(\"\")}</colgroup>`\n    : \"\";\n  const tableStyle = sized ? ` style=\"table-layout:fixed;width:max(100%,${(multi ? 44 : 0) + (o.rowNumbers ? 48 : 0) + cols.reduce((n, c) => n + (c.width || 120), 0)}px)\"` : \"\";\n\n  let body        ;\n  if (t.loading) {\n    body = Array.from({ length: Math.min(Math.max(o.pageSize || 5, 3), 6) }, () => `<tr class=\"dt2-skeleton-row\" aria-hidden=\"true\">${checkHead ? `<td class=\"dt2-td dt2-check\"></td>` : \"\"}${o.rowNumbers ? `<td class=\"dt2-td\"></td>` : \"\"}${cols.map(() => `<td class=\"dt2-td\"><span class=\"dt2-skeleton\"></span></td>`).join(\"\")}</tr>`).join(\"\");\n  } else if (!v.rows.length) {\n    const message = t.rows.length ? \"Aucun résultat pour cette recherche.\" : o.emptyText;\n    body = `<tr><td class=\"dt2-td dt2-emptyrow\" colspan=\"${Math.max(1, colspan)}\"><div class=\"dt2-emptybox\"><span class=\"dt2-emptyicon\" aria-hidden=\"true\">▤</span><span>${esc(message)}</span></div></td></tr>`;\n  } else {\n    body = v.rows.map((rec, i) => {\n      const sel = t.selected.has(rec.id);\n      const check = multi ? `<td class=\"dt2-td dt2-check\"><input type=\"checkbox\" data-dt-check=\"${esc(rec.id)}\" aria-label=\"Sélectionner la ligne ${v.from + i}\"${sel ? \" checked\" : \"\"}></td>` : \"\";\n      const num = o.rowNumbers ? `<td class=\"dt2-td dt2-num-col\">${v.from + i}</td>` : \"\";\n      return `<tr class=\"dt2-tr${sel ? \" is-selected\" : \"\"}\" data-dt-row=\"${esc(rec.id)}\" tabindex=\"0\"${selectable ? ` aria-selected=\"${sel}\"` : \"\"}>${check}${num}${cols.map((c) => {\n        const v = rec.values[c.key], editingHere = t.editing?.id === rec.id && t.editing.key === c.key;\n        let inner        ;\n        if (editingHere) inner = editorHtml(t, c, v, r.id);\n        else if (c.type === \"boolean\" && t.canEdit(c)) inner = `<button type=\"button\" class=\"dt2-bool-btn\" data-dt-toggle=\"${esc(rec.id)}\" data-dt-col=\"${esc(c.key)}\" aria-label=\"Basculer ${esc(c.label)} (actuellement ${v === true ? \"oui\" : \"non\"})\">${cellHtml(t, c, v)}</button>`;\n        else inner = cellHtml(t, c, v);\n        return `<td class=\"dt2-td dt2-${alignOf(c)}${editingHere ? \" is-editing\" : t.canEdit(c) && c.type !== \"boolean\" ? \" dt2-editable\" : \"\"}\" data-dt-col=\"${esc(c.key)}\">${inner}</td>`;\n      }).join(\"\")}</tr>`;\n    }).join(\"\");\n  }\n\n  const footKeys = cols.filter((c) => t.footer[c.key]);\n  const foot = footKeys.length && !t.loading\n    ? `<tfoot><tr class=\"dt2-foot\">${multi ? `<td class=\"dt2-td\"></td>` : \"\"}${o.rowNumbers ? `<td class=\"dt2-td\"></td>` : \"\"}${cols.map((c, i) => {\n      const fn = t.footer[c.key];\n      if (!fn) return `<td class=\"dt2-td\">${i === 0 && !multi ? `<span class=\"dt2-foot-label\">Total</span>` : \"\"}</td>`;\n      const n = t.aggregate(c.key, fn);\n      const shown = fn === \"count\" ? new Intl.NumberFormat(o.locale).format(n) : t.display(c.type === \"progress\" ? { ...c, type: \"percent\" } : c, n);\n      const lab = fn === \"sum\" ? \"Somme\" : fn === \"avg\" ? \"Moyenne\" : fn === \"min\" ? \"Min\" : fn === \"max\" ? \"Max\" : \"Nombre\";\n      return `<td class=\"dt2-td dt2-${alignOf(c)}\"><span class=\"dt2-foot-label\">${lab}</span> <strong>${esc(shown)}</strong></td>`;\n    }).join(\"\")}</tr></tfoot>`\n    : \"\";\n\n  const sizeOptions = [...new Set([...PAGE_SIZES, o.pageSize].filter((n) => n > 0))].sort((a, b) => a - b);\n  const summary = v.filtered === 0 ? \"0 résultat\" : `${new Intl.NumberFormat(o.locale).format(v.from)}–${new Intl.NumberFormat(o.locale).format(v.to)} sur ${new Intl.NumberFormat(o.locale).format(v.filtered)}${v.filtered !== v.total ? ` (${new Intl.NumberFormat(o.locale).format(v.total)} au total)` : \"\"}`;\n  const pager = `<div class=\"dt2-footer\"><span class=\"dt2-summary\" aria-live=\"polite\">${esc(summary)}</span><span class=\"dt2-grow\"></span>`\n    + (o.pageSize > 0 ? `<label class=\"dt2-size\">Lignes <select data-dt-size=\"${esc(r.id)}\" aria-label=\"Lignes par page\">${sizeOptions.map((n) => `<option value=\"${n}\"${n === o.pageSize ? \" selected\" : \"\"}>${n}</option>`).join(\"\")}</select></label>`\n      + `<nav class=\"dt2-pager\" aria-label=\"Pagination\"><button type=\"button\" class=\"dt2-pgbtn\" data-dt-page=\"prev\" aria-label=\"Page précédente\"${v.page <= 0 ? \" disabled\" : \"\"}>‹</button><span class=\"dt2-pageinfo\">${v.page + 1} / ${v.pageCount}</span><button type=\"button\" class=\"dt2-pgbtn\" data-dt-page=\"next\" aria-label=\"Page suivante\"${v.page >= v.pageCount - 1 ? \" disabled\" : \"\"}>›</button></nav>` : \"\")\n    + `</div>`;\n\n  return `<div class=\"dt2 dt2--${o.density}${o.striped ? \" dt2--striped\" : \"\"}${o.hoverable ? \" dt2--hover\" : \"\"}${o.stickyHeader ? \" dt2--sticky\" : \"\"}${t.loading ? \" is-loading\" : \"\"}\" data-dt=\"${esc(r.id)}\">`\n    + (r.title ? `<div class=\"dt2-title\">${esc(r.title)}</div>` : \"\")\n    + (t.notice ? `<div class=\"dt2-notice\" role=\"alert\">${esc(t.notice)}</div>` : \"\")\n    + toolbar\n    + `<div class=\"dt2-scroll\" role=\"region\" aria-label=\"${aria}\" tabindex=\"0\"><table class=\"dt2-table\" aria-busy=\"${t.loading}\" aria-rowcount=\"${v.filtered}\"${tableStyle}>${colgroup}<thead><tr>${checkHead}${numHead}${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`\n    + pager + `</div>`;\n}\n\n\n(function () {\n  \"use strict\";\n  function hydrate(host) {\n    var cfgNode = host.querySelector(\"script[data-dt-config]\");\n    if (!cfgNode) return;\n    var cfg; try { cfg = JSON.parse(cfgNode.textContent || \"{}\"); } catch (e) { return; }\n    var view = host.querySelector(\".dt-site-view\");\n    var t = new DataTable(cfg.options || {});\n    try {\n      if (cfg.columns) t.setColumns(cfg.columns);\n      var data = (cfg.data || \"\").trim();\n      if (data) { if (data.charAt(0) === \"[\") t.setRows(data); else t.setCsv(data); }\n    } catch (e) { t.notice = e && e.message ? e.message : \"Configuration du tableau invalide.\"; }\n    var opts = { id: cfg.id, label: cfg.label, title: cfg.title };\n    function paint(focus, caret) {\n      view.innerHTML = renderDataTable(t, opts);\n      if (!focus) return;\n      var el = view.querySelector(focus);\n      if (!el) return;\n      el.focus();\n      if (caret != null && el.setSelectionRange) { try { el.setSelectionRange(caret, caret); } catch (e) {} }\n    }\n    function guard(fn) { try { fn(); t.notice = \"\"; } catch (e) { t.notice = e && e.message ? e.message : \"Action impossible.\"; } }\n    function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }\n    view.addEventListener(\"click\", function (ev) {\n      var tg = ev.target;\n      var sort = closest(tg, \"[data-dt-sort]\");\n      if (sort) { var k = sort.getAttribute(\"data-dt-sort\"); guard(function () { t.setSort(k); }); paint('[data-dt-sort=\"' + k + '\"]'); return; }\n      var pg = closest(tg, \"[data-dt-page]\");\n      if (pg) { var next = pg.getAttribute(\"data-dt-page\") === \"next\"; t.goToPage(t.page + (next ? 1 : -1)); paint('[data-dt-page=\"' + (next ? \"next\" : \"prev\") + '\"]:not([disabled])'); return; }\n      if (closest(tg, \"[data-dt-clear-filters]\")) { t.clearFilters(); paint(); return; }\n      var row = closest(tg, \"[data-dt-row]\");\n      if (row && !closest(tg, \"input, button, a, select, label\") && t.options.selection !== \"none\") {\n        var id = row.getAttribute(\"data-dt-row\");\n        t.select(id, t.options.selection === \"multiple\" ? undefined : true);\n        paint('[data-dt-row=\"' + id + '\"]');\n      }\n    });\n    view.addEventListener(\"input\", function (ev) {\n      var s = closest(ev.target, \"[data-dt-search]\");\n      if (!s) return;\n      var caret = s.selectionStart;\n      t.setQuery(s.value);\n      paint(\"[data-dt-search]\", caret);\n    });\n    view.addEventListener(\"change\", function (ev) {\n      var tg = ev.target;\n      var size = closest(tg, \"[data-dt-size]\");\n      if (size) { guard(function () { t.setPageSize(Number(size.value)); }); paint(\"[data-dt-size]\"); return; }\n      var chk = closest(tg, \"[data-dt-check]\");\n      if (chk) { var cid = chk.getAttribute(\"data-dt-check\"); t.select(cid, chk.checked); paint('[data-dt-check=\"' + cid + '\"]'); return; }\n      var all = closest(tg, \"[data-dt-all]\");\n      if (all) { t.selectAll(all.checked); paint(\"[data-dt-all]\"); }\n    });\n    paint();\n  }\n  function start() {\n    var hosts = document.querySelectorAll(\"[data-dt-site]\");\n    for (var i = 0; i < hosts.length; i++) hydrate(hosts[i]);\n  }\n  if (document.readyState === \"loading\") document.addEventListener(\"DOMContentLoaded\", start); else start();\n})();\n})();\n";
/** Feuille de style du composant (ajoutée à site.css quand une page contient un DataTable). */
export const DATATABLE_CSS = "/* ───────── DataTable (v0.7.307) : tableau de données moderne ───────── */\n.dt2 {\n  --dt-ink: #1d2433; --dt-muted: #667085; --dt-line: #e4e7ec; --dt-head: #f8fafc; --dt-stripe: #fafbfd; --dt-hover: #f1f5fd;\n  --dt-accent: #2563eb; --dt-accent-soft: #e8f0ff; --dt-row: 40px; --dt-pad: 14px; --dt-fs: 13px;\n  display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; box-sizing: border-box;\n  font: 400 var(--dt-fs)/1.4 system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif; color: var(--dt-ink); text-align: left; background: #fff;\n}\n.dt2 *, .dt2 *::before, .dt2 *::after { box-sizing: border-box; }\n.dt2--compact { --dt-row: 30px; --dt-pad: 10px; --dt-fs: 12px; }\n.dt2--comfortable { --dt-row: 52px; --dt-pad: 18px; --dt-fs: 14px; }\n.dt2-grow { flex: 1 1 auto; }\n.dt2-title { padding: 14px var(--dt-pad) 4px; font-weight: 650; font-size: 1.15em; }\n.dt2-notice { margin: 8px var(--dt-pad); padding: 8px 10px; border-radius: 8px; background: #fef3f2; color: #b42318; border: 1px solid #fecdca; font-size: 12px; }\n.dt2-toolbar { display: flex; align-items: center; gap: 10px; padding: 10px var(--dt-pad); flex: none; }\n.dt2-search { position: relative; display: block; flex: 0 1 280px; min-width: 120px; }\n.dt2-search-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-52%); color: var(--dt-muted); font-size: 15px; pointer-events: none; }\n.dt2-search input { width: 100%; height: 34px; padding: 0 12px 0 32px; border: 1px solid var(--dt-line); border-radius: 9px; background: #fff; color: inherit; font: inherit; outline: none; transition: border-color .15s, box-shadow .15s; }\n.dt2-search input:focus { border-color: var(--dt-accent); box-shadow: 0 0 0 3px var(--dt-accent-soft); }\n.dt2-chip { height: 26px; padding: 0 10px; border: 0; border-radius: 13px; background: var(--dt-accent-soft); color: var(--dt-accent); font: 600 11.5px/1 inherit; cursor: pointer; }\n.dt2-selected { font-size: 12px; font-weight: 600; color: var(--dt-accent); background: var(--dt-accent-soft); padding: 4px 10px; border-radius: 13px; }\n.dt2-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; border-top: 1px solid var(--dt-line); border-bottom: 1px solid var(--dt-line); outline: none; }\n.dt2-scroll:focus-visible { box-shadow: inset 0 0 0 2px var(--dt-accent-soft); }\n.dt2-table { width: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; }\n.dt2-th { padding: 0 var(--dt-pad); height: calc(var(--dt-row) * .9); background: var(--dt-head); color: var(--dt-muted); font-size: .85em; font-weight: 650; letter-spacing: .03em; text-transform: uppercase; border-bottom: 1px solid var(--dt-line); white-space: nowrap; }\n.dt2--sticky .dt2-th { position: sticky; top: 0; z-index: 2; }\n.dt2-left { text-align: left; } .dt2-right { text-align: right; } .dt2-center { text-align: center; }\n.dt2-sort { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer; }\n.dt2-right .dt2-sort { flex-direction: row-reverse; }\n.dt2-sort:hover, .dt2-sort.is-active { color: var(--dt-ink); }\n.dt2-sort:focus-visible, .dt2-pgbtn:focus-visible, .dt2-chip:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; border-radius: 4px; }\n.dt2-arrow { font-size: .8em; opacity: .45; } .dt2-sort.is-active .dt2-arrow { opacity: 1; color: var(--dt-accent); }\n.dt2-th-label { overflow: hidden; text-overflow: ellipsis; }\n.dt2-td { padding: 0 var(--dt-pad); height: var(--dt-row); border-bottom: 1px solid #eef0f4; vertical-align: middle; max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dt2--striped .dt2-tr:nth-child(even) .dt2-td { background: var(--dt-stripe); }\n.dt2--hover .dt2-tr:hover .dt2-td { background: var(--dt-hover); }\n.dt2-tr { outline: none; cursor: default; }\n.dt2-tr:focus-visible .dt2-td { box-shadow: inset 0 2px 0 var(--dt-accent), inset 0 -2px 0 var(--dt-accent); }\n.dt2 .dt2-tr.is-selected .dt2-td { background: var(--dt-accent-soft); }\n.canvas.preview .dt2-tr[aria-selected] { cursor: pointer; }\n.dt2-check { width: 44px; text-align: center; padding: 0 6px; }\n.dt2-check input { width: 16px; height: 16px; margin: 0; accent-color: var(--dt-accent); cursor: pointer; vertical-align: middle; }\n.dt2-num-col { width: 48px; color: var(--dt-muted); text-align: right; }\n.dt2-empty { color: #c0c6d2; }\n.dt2-badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: .92em; font-weight: 600; line-height: 1.5; }\n.dt2-badge--green { background: #e7f7ee; color: #0b7a3e; } .dt2-badge--amber { background: #fff4e0; color: #a65f00; }\n.dt2-badge--red { background: #fdecea; color: #b42318; } .dt2-badge--blue { background: #e8f0ff; color: #1d4ed8; }\n.dt2-badge--violet { background: #f1ebff; color: #6d3fd1; } .dt2-badge--gray { background: #eef0f4; color: #475467; }\n.dt2-bool { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; font-size: 12px; font-weight: 700; }\n.dt2-bool--yes { background: #e7f7ee; color: #0b7a3e; } .dt2-bool--no { color: #c0c6d2; }\n.dt2-progress { position: relative; display: block; min-width: 90px; height: 18px; border-radius: 9px; background: #eef0f4; overflow: hidden; }\n.dt2-progress-bar { position: absolute; inset: 0 auto 0 0; background: #bfd3ff; border-radius: 9px; }\n.dt2-progress-text { position: relative; display: block; text-align: center; font-size: 11px; font-weight: 650; line-height: 18px; color: #0f1b3d; mix-blend-mode: normal; }\n.dt2-foot .dt2-td { position: sticky; bottom: 0; background: var(--dt-head); border-top: 1px solid var(--dt-line); border-bottom: 0; font-weight: 600; }\n.dt2-foot-label { font-size: .8em; font-weight: 500; color: var(--dt-muted); text-transform: uppercase; letter-spacing: .03em; margin-right: 4px; }\n.dt2-emptyrow { height: auto; padding: 0; border-bottom: 0; max-width: none; }\n.dt2-emptybox { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 40px 16px; color: var(--dt-muted); white-space: normal; text-align: center; }\n.dt2-emptyicon { font-size: 28px; opacity: .5; }\n.dt2-skeleton { display: block; height: 12px; width: 70%; border-radius: 6px; background: linear-gradient(90deg, #eef0f4 25%, #f8f9fb 50%, #eef0f4 75%); background-size: 200% 100%; animation: dt2-shimmer 1.2s linear infinite; }\n@keyframes dt2-shimmer { to { background-position: -200% 0; } }\n.dt2-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 8px var(--dt-pad); flex: none; color: var(--dt-muted); font-size: .92em; }\n.dt2-size select { height: 28px; margin-left: 4px; padding: 0 6px; border: 1px solid var(--dt-line); border-radius: 7px; background: #fff; color: var(--dt-ink); font: inherit; }\n.dt2-pager { display: inline-flex; align-items: center; gap: 6px; }\n.dt2-pgbtn { width: 30px; height: 30px; border: 1px solid var(--dt-line); border-radius: 8px; background: #fff; color: var(--dt-ink); font-size: 16px; line-height: 1; cursor: pointer; }\n.dt2-pgbtn:hover:not(:disabled) { background: var(--dt-hover); border-color: #cdd5e3; }\n.dt2-pgbtn:disabled { opacity: .4; cursor: default; }\n.dt2-pageinfo { min-width: 52px; text-align: center; font-variant-numeric: tabular-nums; color: var(--dt-ink); }\n@media (prefers-reduced-motion: reduce) { .dt2-skeleton { animation: none; } }\n\n/* DataTable : édition des cellules et redimensionnement des colonnes */\n.dt2 .dt2-th { position: relative; }\n.dt2 .dt2-resizer { position: absolute; top: 0; right: -3px; width: 7px; height: 100%; cursor: col-resize; z-index: 2; touch-action: none; }\n.dt2 .dt2-resizer::after { content: \"\"; position: absolute; top: 25%; bottom: 25%; left: 3px; width: 1px; background: currentColor; opacity: .18; transition: opacity .12s, background .12s; }\n.dt2 .dt2-th:hover .dt2-resizer::after, .dt2 .dt2-resizer:hover::after { opacity: .6; background: #4f7cff; width: 2px; left: 2px; }\n.dt2 .dt2-table[style*=\"fixed\"] .dt2-td, .dt2 .dt2-table.is-fixed .dt2-td { overflow: hidden; text-overflow: ellipsis; }\n.dt2 .dt2-td.dt2-editable { cursor: cell; }\n.dt2 .dt2-td.is-editing { padding: 0 !important; box-shadow: inset 0 0 0 2px #4f7cff; background: #fff; }\n.dt2 .dt2-editor { width: 100%; height: 100%; min-height: 32px; box-sizing: border-box; border: 0; outline: 0; padding: 6px 10px; font: inherit; color: inherit; background: transparent; }\n.dt2 .dt2-bool-btn { border: 0; background: transparent; padding: 2px; margin: 0; cursor: pointer; font: inherit; border-radius: 8px; }\n.dt2 .dt2-bool-btn:hover, .dt2 .dt2-bool-btn:focus-visible { outline: 2px solid #4f7cff; outline-offset: 1px; }\n\n/* ── Navigation & menus : Pagination, onglets, zone de menu contextuel (v0.7.308) ── */\n.w-pagination { display: flex; flex-direction: row; align-items: center !important; justify-content: center !important; flex-wrap: wrap; gap: 6px; overflow: hidden; }\n.w-pagination .w-page-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; min-width: 34px; min-height: 34px; padding: 0 8px; border: 1px solid color-mix(in srgb, currentColor 22%, transparent); border-radius: 7px; background: transparent; color: inherit; font: inherit; cursor: pointer; box-sizing: border-box; }\n.w-pagination .w-page-btn:hover:not(:disabled):not(.is-active) { background: color-mix(in srgb, currentColor 9%, transparent); }\n.w-pagination .w-page-btn:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }\n.w-pagination .w-page-btn.is-active { background: #2563eb; border-color: #2563eb; color: #fff; font-weight: 650; cursor: default; }\n.w-pagination .w-page-btn:disabled { opacity: .4; cursor: not-allowed; }\n.w-pagination.is-design .w-page-btn { cursor: inherit; }\n.w-pagination .w-page-gap { opacity: .6; padding: 0 2px; }\n.w-pagination .w-page-status { flex-basis: 100%; text-align: center; font-size: .8em; opacity: .7; }\n.w-navigation-tabs .w-nav-item { border-radius: 7px 7px 0 0; }\n.w-navigation-tabs .w-nav-item:focus-visible, .w-navigation .w-nav-item:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }\n.w-contextzone { flex-direction: column; align-items: center !important; justify-content: center !important; gap: 4px; border: 1px dashed color-mix(in srgb, currentColor 35%, transparent); border-radius: 8px; cursor: context-menu; text-align: center; }\n.w-contextzone:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }\n.w-contextzone small { opacity: .7; }\n@media (max-width: 640px) { .w-pagination .w-page-btn { min-width: 40px; min-height: 40px; } }\n.ps-web-note { margin: 14px 0 4px; padding: 10px 12px; border: 1px solid #e1e6ef; border-radius: 10px; font-size: 12px; line-height: 1.5; }\n\n/* Composants « Site web » (aperçu dans le canevas) */\n.w-site-rows { margin: 4px 0; padding-left: 18px; font-weight: normal; font-size: 12px; opacity: .85; text-align: left; overflow: hidden; }\n.w-site small { opacity: .6; }\n\n/* v0.7.312 — Champs de saisie modernes, fluides et adaptatifs à leur conteneur. */\n.w-form-special { box-sizing: border-box; min-width: 0; max-width: 100%; }\n.w-form-special input.w-native:not([type=\"range\"]):not([type=\"color\"]):not([type=\"checkbox\"]):not([type=\"file\"]),\n.w-form-special select.w-native,\n.w-form-special textarea.w-native {\n  display: block; width: 100%; min-width: 0; max-width: 100%; min-height: 42px;\n  box-sizing: border-box; padding: 9px 12px; border: 1px solid var(--border, #cbd5e1);\n  border-radius: 10px; background: var(--surface, #fff); color: var(--text, #182230);\n  font: inherit; font-size: clamp(12px, 3.2cqi, 15px); line-height: 1.35;\n  text-align: start; outline: none; box-shadow: 0 1px 2px rgba(16,24,40,.05);\n  transition: border-color .16s ease, box-shadow .16s ease, background-color .16s ease;\n}\n.w-form-special input.w-native::placeholder { color: var(--text-muted, #98a2b3); opacity: 1; }\n.w-form-special input.w-native:focus-visible,\n.w-form-special select.w-native:focus-visible,\n.w-form-special textarea.w-native:focus-visible {\n  border-color: var(--primary, #2563eb); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary, #2563eb) 18%, transparent);\n}\n.w-form-special input.w-native[aria-invalid=\"true\"] { border-color: #dc2626; box-shadow: 0 0 0 2px rgba(220,38,38,.12); }\n.w-form-special .w-native[type=\"password\"] { letter-spacing: .04em; }\n@container wf (max-width: 220px) {\n  .w-form-special input.w-native:not([type=\"range\"]):not([type=\"color\"]):not([type=\"checkbox\"]):not([type=\"file\"]),\n  .w-form-special select.w-native { min-height: 36px; padding: 7px 9px; border-radius: 8px; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .w-form-special .w-native { transition: none; }\n}\n\n/* Déploiements : plateformes cibles et paramètres de build en listes déroulantes. */\n.deploy-combo { position: relative; min-width: 0; }\n.deploy-combo-btn { display: flex; align-items: center; gap: 6px; width: 100%; height: 28px; padding: 2px 8px; border: 1px solid var(--border, #d9dee7); border-radius: 6px; background: var(--surface, #fff); color: inherit; font: inherit; font-size: 12px; text-align: start; cursor: pointer; box-sizing: border-box; }\n.deploy-combo-btn:hover, .deploy-combo.open .deploy-combo-btn { border-color: var(--accent, #5b8def); }\n.deploy-combo-label { flex: none; font-weight: 600; }\n.deploy-combo-value { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .8; }\n.deploy-combo-caret { flex: none; font-size: 11px; opacity: .7; }\n.deploy-combo-pop { position: fixed; z-index: 1000; display: flex; flex-direction: column; gap: 4px; padding: 6px; border: 1px solid var(--border, #d9dee7); border-radius: 8px; background: var(--surface, #fff); box-shadow: 0 8px 24px rgba(0,0,0,.18); box-sizing: border-box; }\n.deploy-combo-pop[hidden] { display: none; }\n.deploy-combo-pop-wide { width: 270px; gap: 8px; padding: 10px; }\n.deploy-combo-pop .deploy-target { border-color: transparent; }\n.deploy-combo-pop .deploy-target:hover { background: var(--surface-hover, #f3f5f9); }\n.deploy-combo-pop .deploy-setting { white-space: normal; }\n.deploy-radios { flex-direction: row; align-items: center; gap: 12px; }\n.deploy-radios > span { font-weight: 600; margin-inline-end: 4px; }\n.deploy-radio { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }\n.deploy-radio input { margin: 0; accent-color: var(--accent, #5b8def); }\n\n/* Génération et paquets : colonne de deux combobox à gauche, boutons de génération à droite. */\n.deploy-build-actions { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px; width: auto; }\n.deploy-combos { flex: none; display: flex; flex-direction: column; justify-content: center; gap: 6px; width: 200px; }\n.deploy-combos .deploy-combo { width: 100%; }\n.deploy-build-actions > .rb-btn { flex: none; }\n\n/* v0.7.315 — icônes SVG du ruban et sélection multiple par rectangle */\n.rb-ico-svg { display:inline-flex; align-items:center; justify-content:center; }\n.rb-ico-svg svg, .ribbon-tab-icon svg { display:block; width:18px; height:18px; flex:none; }\n.ribbon-tab { display:inline-flex; align-items:center; justify-content:center; gap:7px; }\n.ribbon-tab-icon { display:inline-flex; align-items:center; justify-content:center; opacity:.9; }\n.bk-marquee-selection {\n  position:fixed; z-index:2147483000; pointer-events:none;\n  border:1px solid #2563eb; background:rgba(37,99,235,.14);\n  box-shadow:0 0 0 1px rgba(255,255,255,.55) inset;\n}\nbody.dragging { cursor:grabbing; }\n\n\n/* Bibliothèque compacte : pictogramme SVG + nom, description au survol. */\n.catalog-group-items .component {\n  grid-template-columns: 34px minmax(0, 1fr);\n  grid-template-rows: minmax(34px, auto);\n  align-items: center;\n  min-height: 54px;\n  padding: 8px 9px;\n  gap: 7px;\n}\n.catalog-group-items .component-icon {\n  width: 32px;\n  height: 32px;\n  display: grid;\n  place-items: center;\n  border-radius: 8px;\n}\n.catalog-group-items .component-icon svg {\n  display: block;\n  width: 22px;\n  height: 22px;\n}\n.catalog-group-items .component-label {\n  grid-column: 2;\n  grid-row: 1;\n  align-self: center;\n  min-width: 0;\n}\n.catalog-group-items .component-label b {\n  display: block;\n  font-size: 11px;\n  line-height: 1.35;\n  font-weight: 600;\n  overflow-wrap: anywhere;\n}\n.catalog-group-items .catalog-status,\n.catalog-group-items .plus,\n.catalog-group-items .component-description {\n  display: none !important;\n}\n.catalog-category-icon {\n  display: inline-grid;\n  place-items: center;\n}\n.catalog-category-icon svg {\n  display: block;\n}\n\n\n/* v0.7.317 — densité typographique des panneaux Propriétés, Interface et Projet.\n   Échelle desktop : 9 px pour les libellés, 10 px pour les valeurs, 11 px pour les titres. */\n.inspector {\n  font-size: 10px;\n}\n.inspector .tabs button {\n  padding: 9px 3px;\n  font-size: 10px;\n  line-height: 1.2;\n}\n.inspector-body {\n  padding: 8px 10px 16px;\n  font-size: 10px;\n}\n.inspector-body :is(h1, h2, h3, h4, legend, .section-title, .group-title) {\n  font-size: 11px !important;\n  line-height: 1.3;\n}\n.inspector-body :is(p, small, .muted, .hint, .help-text, .field-description) {\n  font-size: 9px !important;\n  line-height: 1.35;\n}\n.inspector-body label {\n  font-size: 9px !important;\n  line-height: 1.25;\n  margin-top: 6px;\n}\n.inspector-body :is(input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]), select, textarea) {\n  font-family: inherit;\n  font-size: 10px !important;\n  line-height: 1.3;\n  min-height: 27px;\n  margin-top: 3px;\n  padding: 4px 6px;\n  border-radius: 5px;\n}\n.inspector-body textarea {\n  min-height: 52px;\n}\n.inspector-body :is(button, .button, .btn) {\n  font-family: inherit;\n  font-size: 9px !important;\n  line-height: 1.25;\n  padding: 5px 7px;\n}\n.inspector-body :is(input[type=checkbox], input[type=radio]) {\n  width: 14px;\n  height: 14px;\n}\n.inspector-body :is(.field, .form-row, .property-row, .setting-row) {\n  gap: 4px;\n  margin-bottom: 6px;\n}\n.inspector-body :is(hr, .separator, .divider) {\n  margin: 8px 0;\n}\n\n/* Navigation des interfaces et explorateur de projet : lignes plus denses. */\n#pal-interfaces .palette-body,\n#pal-explorer .project-explorer-body {\n  padding: 5px 6px;\n}\n#pal-interfaces .iface-list {\n  gap: 2px;\n}\n#pal-interfaces .iface,\n#pal-interfaces .iface-main {\n  min-height: 27px;\n}\n#pal-interfaces .iface-main {\n  gap: 5px;\n  padding: 4px 5px;\n  font-size: 10px;\n}\n#pal-interfaces .iface-name {\n  font-size: 10px;\n  line-height: 1.25;\n}\n#pal-interfaces .iface-n,\n#pal-interfaces .iface-actions button,\n#pal-interfaces .iface-ico {\n  font-size: 9px;\n}\n#pal-interfaces .iface-actions button {\n  width: 22px;\n  height: 22px;\n  padding: 2px;\n}\n#pal-interfaces .palette-head,\n#pal-explorer .palette-head {\n  min-height: 27px;\n}\n#pal-interfaces .palette-toggle,\n#pal-explorer .palette-toggle {\n  font-size: 9px;\n  letter-spacing: .035em;\n}\n#pal-interfaces .catalog-count,\n#pal-explorer .catalog-count {\n  font-size: 9px;\n}\n.project-explorer-tree,\n.project-explorer-tree :is(button, a, span, small, strong, b) {\n  font-size: 9px;\n  line-height: 1.3;\n}\n.explorer-hint {\n  font-size: 9px;\n  line-height: 1.35;\n}\n\n/* Fenêtres de gestion et paramètres du projet. */\n.project-modal {\n  font-size: 10px;\n  padding: 16px;\n}\n.project-modal h2 {\n  font-size: 16px;\n  line-height: 1.3;\n}\n.project-modal header p,\n.project-modal :is(p, small, label, .muted, .hint) {\n  font-size: 9px;\n  line-height: 1.35;\n}\n.project-modal :is(input:not([type=checkbox]):not([type=radio]):not([type=color]), select, textarea) {\n  font-family: inherit;\n  font-size: 10px;\n  min-height: 28px;\n  padding: 4px 6px;\n}\n.project-modal :is(button, .button, .btn) {\n  font-size: 9px;\n  padding: 5px 8px;\n}\n.project-entry {\n  padding: 8px;\n  gap: 6px;\n}\n.project-entry-info b {\n  font-size: 10px;\n}\n.project-entry-info span,\n.project-modal footer small {\n  font-size: 9px;\n}\n\n/* Préserve la lisibilité et le confort tactile sur les appareils tactiles. */\n@media (pointer: coarse) {\n  .inspector-body :is(input, select, textarea),\n  .project-modal :is(input, select, textarea) {\n    font-size: 16px !important;\n    min-height: 40px;\n  }\n  .inspector-body :is(button, .button, .btn),\n  .project-modal :is(button, .button, .btn) {\n    min-height: 36px;\n  }\n}\n\n\n/* v0.7.318 — lisibilité renforcée dans tout le Studio (+2 px environ).\n   Les styles du canevas et des applications conçues restent indépendants. */\n:root {\n  --studio-font-xs: 10px;\n  --studio-font-sm: 11px;\n  --studio-font-md: 12px;\n  --studio-font-lg: 13px;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar) {\n  font-family: \"Segoe UI\", system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif;\n  font-size: 11px;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar)\n:where(button, input, select, textarea) {\n  font-family: inherit;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar)\n:where(button, a, label, .muted, small, .hint, .help-text, .catalog-count,\n       .palette-toggle, .palette-head, .tab, .tabs button, .rb-btn, .iface-main,\n       .project-explorer-tree, .explorer-hint) {\n  font-size: 11px;\n  line-height: 1.35;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar)\n:where(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),\n       select, textarea) {\n  font-size: 12px;\n  line-height: 1.35;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar)\n:where(h1, h2, h3, h4, legend, .section-title, .group-title, .panel-title) {\n  font-size: 13px;\n  line-height: 1.3;\n}\n:where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n       .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n       .ctx-menu, .options-menu, .code-workspace, .toast, .notification,\n       .palette, .toolbar, .statusbar) button {\n  line-height: 1.3;\n}\n/* Bibliothèque de composants : nom un peu plus grand, sans réintroduire les descriptions longues. */\n.catalog-group-items .component-label b {\n  font-size: 12px;\n}\n.catalog-group-items .component {\n  min-height: 58px;\n}\n.catalog-group-items .component-icon {\n  width: 34px;\n  height: 34px;\n}\n/* Panneau Propriétés : priorité aux tailles lisibles de la nouvelle échelle. */\n.inspector,\n.inspector-body {\n  font-size: 11px;\n}\n.inspector .tabs button,\n.inspector-body label,\n.inspector-body :is(button, .button, .btn) {\n  font-size: 11px !important;\n}\n.inspector-body :is(h1, h2, h3, h4, legend, .section-title, .group-title) {\n  font-size: 13px !important;\n}\n.inspector-body :is(p, small, .muted, .hint, .help-text, .field-description) {\n  font-size: 11px !important;\n}\n.inspector-body :is(input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]), select, textarea) {\n  font-size: 12px !important;\n  min-height: 30px;\n}\n/* Interfaces et projet : libellés et arborescence rehaussés. */\n#pal-interfaces .iface-main,\n#pal-interfaces .iface-name,\n#pal-interfaces .palette-toggle,\n#pal-explorer .palette-toggle,\n.project-explorer-tree,\n.project-explorer-tree :is(button, a, span, small, strong, b),\n.explorer-hint {\n  font-size: 11px;\n}\n#pal-interfaces .iface-n,\n#pal-interfaces .iface-actions button,\n#pal-interfaces .iface-ico,\n#pal-interfaces .catalog-count,\n#pal-explorer .catalog-count {\n  font-size: 10px;\n}\n.project-modal,\n.project-modal :is(p, small, label, .muted, .hint, button) {\n  font-size: 11px;\n}\n.project-modal :is(input:not([type=checkbox]):not([type=radio]):not([type=color]), select, textarea) {\n  font-size: 12px;\n  min-height: 30px;\n}\n/* Touch : conserver les dimensions accessibles et empêcher le zoom automatique des navigateurs mobiles. */\n@media (pointer: coarse) {\n  :where(.titlebar, .ribbon, .sidebar, .inspector, .backstage,\n         .studio-footer, .project-modal, .bg-modal, .dlg-layer, .dlg,\n         .ctx-menu, .options-menu, .code-workspace, .palette, .toolbar)\n  :where(input, select, textarea) {\n    font-size: 16px !important;\n    min-height: 40px;\n  }\n}\n\n/* Palette de mise en forme rapide, affichée au survol d'un composant en mode Création. */\n.bk-floating-format {\n  position: fixed;\n  z-index: 10050;\n  display: flex;\n  align-items: center;\n  gap: 5px;\n  padding: 7px 9px;\n  border: 1px solid #cbd5e1;\n  border-radius: 10px;\n  background: #fff;\n  color: #172033;\n  box-shadow: 0 8px 28px rgba(15, 23, 42, .2);\n  font: 12px/1.2 Inter, \"Segoe UI\", sans-serif;\n  white-space: nowrap;\n}\n.bk-floating-format[hidden] { display: none !important; }\n.bk-floating-format label { display: inline-flex; align-items: center; gap: 4px; margin: 0; }\n.bk-floating-format .bk-format-size > span { font-weight: 700; font-size: 13px; }\n.bk-floating-format input[type=\"number\"] {\n  width: 48px; height: 28px; padding: 2px 4px; border: 1px solid #d5dce6; border-radius: 5px;\n  color: #172033; background: #fff; font-size: 12px;\n}\n.bk-floating-format select {\n  width: 116px; height: 28px; padding: 2px 5px; border: 1px solid #d5dce6; border-radius: 5px;\n  color: #172033; background: #fff; font-size: 11px;\n}\n.bk-floating-format .bk-format-color {\n  position: relative; width: 29px; height: 28px; justify-content: center;\n  border: 1px solid #d5dce6; border-radius: 5px; cursor: pointer; overflow: hidden;\n}\n.bk-floating-format .bk-format-color span { font-weight: 800; font-size: 16px; pointer-events: none; }\n.bk-floating-format .bk-format-color input[type=\"color\"] {\n  position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer;\n}\n.bk-floating-format .bk-format-bg span { font-size: 13px; }\n.bk-floating-format .bk-format-separator { width: 1px; height: 22px; background: #e2e8f0; margin: 0 2px; }\n.bk-floating-format .bk-format-align { display: flex; gap: 2px; }\n.bk-floating-format .bk-format-align button {\n  width: 27px; height: 28px; padding: 0; border: 1px solid transparent; border-radius: 5px;\n  color: #334155; background: transparent; font-size: 16px; cursor: pointer;\n}\n.bk-floating-format .bk-format-align button[data-format-align=\"left\"] { transform: scaleX(.85); }\n.bk-floating-format .bk-format-align button[data-format-align=\"right\"] { transform: scaleX(.85); }\n.bk-floating-format .bk-format-align button:hover { background: #f1f5f9; }\n.bk-floating-format .bk-format-align button.active { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }\n@media (max-width: 640px) {\n  .bk-floating-format { gap: 3px; padding: 5px; max-width: calc(100vw - 12px); }\n  .bk-floating-format select { width: 94px; }\n}\n\n\n/* v0.7.320 — palette flottante d'outils : icônes compactes, libellés au survol. */\n.canvas-wrap { position: relative; }\n.bk-floating-component-tools {\n  position: absolute; z-index: 35; right: 12px; top: 50%; transform: translateY(-50%);\n  width: 164px; max-height: min(66vh, 560px); display: flex; flex-direction: column;\n  overflow: hidden; border: 1px solid #cbd5e1; border-radius: 12px;\n  background: rgba(255,255,255,.96); box-shadow: 0 8px 26px rgba(15,23,42,.18);\n  backdrop-filter: blur(8px);\n}\n.bk-floating-component-tools[hidden] { display: none !important; }\n.bk-floating-tools-head { flex: none; display:flex; align-items:center; gap:7px; padding:7px 8px;\n  border-bottom:1px solid #e2e8f0; color:#475569; font-size:11px; font-weight:700; }\n.bk-floating-tools-caption { flex:1; }\n.bk-floating-tools-hint { color:#94a3b8; font-size:8px; font-weight:500; white-space:nowrap; }\n.bk-floating-tools-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:5px;\n  overflow-y:auto; overscroll-behavior:contain; padding:8px; }\n.bk-floating-tool { display:grid; place-items:center; width:32px; height:32px; min-width:0; padding:4px;\n  border:1px solid transparent; border-radius:7px; background:transparent; color:#475569; cursor:grab; }\n.bk-floating-tool svg { display:block; width:21px; height:21px; }\n.bk-floating-tool:hover, .bk-floating-tool:focus-visible { border-color:#bfdbfe; background:#eff6ff; color:#1d4ed8; outline:none; }\n.bk-floating-tool:active, .bk-floating-tool.is-dragging { cursor:grabbing; opacity:.55; }\n.bk-format-text-color span { position:relative; padding-bottom:4px; }\n.bk-format-text-color span::after { content:\"\"; position:absolute; left:0; right:0; bottom:0; height:3px;\n  border-radius:2px; background:var(--bk-format-swatch,#182230); }\n.bk-format-bg span { color:var(--bk-format-swatch,#ffffff); text-shadow:0 0 1px #475569,0 0 2px #475569; }\n.bk-format-bg { background:linear-gradient(135deg,#fff 0 45%,var(--bk-format-swatch,#fff) 46% 100%); }\n@media (max-width: 760px) {\n  .bk-floating-component-tools { right:7px; width:132px; max-height:48vh; }\n  .bk-floating-tools-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:3px; padding:6px; }\n  .bk-floating-tool { width:32px; height:32px; }\n}\n\n\n/* v0.7.321 — palette d'outils déplaçable et repliable dans le pied du Studio. */\n.bk-floating-component-tools {\n  position: fixed;\n  right: 12px;\n  top: 50%;\n  left: auto;\n  transform: translateY(-50%);\n  z-index: 1200;\n  max-width: min(164px, calc(100vw - 16px));\n}\n.bk-floating-tools-head {\n  cursor: grab;\n  user-select: none;\n  touch-action: none;\n}\n.bk-floating-component-tools.is-moving .bk-floating-tools-head { cursor: grabbing; }\n.bk-floating-tools-grip {\n  color: #94a3b8;\n  font-size: 15px;\n  line-height: 1;\n  cursor: grab;\n}\n.bk-floating-tools-close {\n  display: grid;\n  place-items: center;\n  flex: none;\n  width: 22px;\n  height: 22px;\n  padding: 0;\n  border: 0;\n  border-radius: 6px;\n  background: transparent;\n  color: #64748b;\n  font-size: 19px;\n  line-height: 1;\n  cursor: pointer;\n}\n.bk-floating-tools-close:hover { background: #fee2e2; color: #b91c1c; }\n.bk-floating-tools-restore {\n  position: fixed;\n  z-index: 1199;\n  left: 50%;\n  bottom: 34px;\n  transform: translateX(-50%);\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  min-height: 30px;\n  padding: 5px 11px;\n  border: 1px solid #cbd5e1;\n  border-radius: 9px;\n  background: rgba(255,255,255,.97);\n  color: #334155;\n  box-shadow: 0 3px 12px rgba(15,23,42,.16);\n  font: 600 11px/1.2 inherit;\n  cursor: pointer;\n}\n.bk-floating-tools-restore:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }\n.bk-floating-tools-restore[hidden] { display: none !important; }\n@media (max-width: 760px) {\n  .bk-floating-tools-restore { bottom: 42px; }\n}\n\n\n/* ───────── Icônes SVG hors ruban (éditeur de dessin, panneaux latéraux) ───────── */\n.rb-svg { display: block; width: 1em; height: 1em; flex: none; }\n.drawing-editor .de-tool .rb-svg { width: 20px; height: 20px; }\n.drawing-editor .de-head-actions button:has(> .rb-svg) { display: inline-grid; place-items: center; width: 32px; height: 30px; padding: 0; }\n.drawing-editor .de-head-actions button .rb-svg { width: 17px; height: 17px; }\n.drawing-editor .de-panel button:has(> .rb-svg), .drawing-editor .de-side button:has(> .rb-svg) { display: inline-flex; align-items: center; justify-content: center; gap: 5px; }\n.drawing-editor .de-panel button .rb-svg { width: 14px; height: 14px; }\n.palette-toggle .chev .rb-svg { width: 14px; height: 14px; }\n.palette-add .rb-svg { width: 16px; height: 16px; }\n.palette-head + .palette-body .catalog-group-actions button, .catalog-group-actions button { display: inline-flex; align-items: center; gap: 4px; }\n.catalog-group-actions .rb-svg { width: 13px; height: 13px; }\n.layer-icon .rb-svg { width: 15px; height: 15px; }\n.layer .icon-btn { display: inline-grid; place-items: center; }\n.layer .icon-btn .rb-svg { width: 15px; height: 15px; }\n.iface-ico { display: inline-grid; place-items: center; }\n.iface-ico .rb-svg { width: 15px; height: 15px; }\n.iface-actions button { display: inline-grid; place-items: center; }\n.iface-actions button .rb-svg { width: 14px; height: 14px; }\n.module-flag .rb-svg { display: inline-block; width: 12px; height: 12px; vertical-align: -2px; color: #d92d20; }\n\n/* Menu Fichier (backstage) et barre de titre : icônes SVG */\n.backstage-nav .bs-ico { display: inline-grid; place-items: center; }\n.backstage-nav .bs-ico .rb-svg { width: 20px; height: 20px; }\n.backstage-nav .bs-back { display: inline-grid; place-items: center; }\n.backstage-nav .bs-back .rb-svg { width: 20px; height: 20px; }\n.app-controls button { display: inline-grid; place-items: center; }\n.app-controls button .rb-svg { width: 14px; height: 14px; }\n/* connexion API : champs conditionnels et état de connexion */\n[data-rest-only][hidden],[data-auth-block][hidden],[data-auth-sub][hidden]{display:none!important}\n.source-entry small em.source-status{font-style:normal;font-weight:800;display:inline}\n.source-entry small em.source-status[data-status=\"on\"]{color:#1d8a4e}\n.source-entry small em.source-status[data-status=\"off\"]{color:#b0701a}\n.dlg-field input[type=password]{letter-spacing:.12em}\n/* les fenêtres de saisie (mot de passe, jeton, requête…) s'ouvrent au-dessus des fenêtres « bg-modal » (Sources de données) */\nbody:has(.bg-modal:not([hidden])) .dlg-layer:not([hidden]){z-index:10100}\nbody:has(.bg-modal:not([hidden])) .toast{z-index:10200}\n\n\n/* ───────── v0.7.325 — icônes SVG de la boîte à outils et de la Bibliothèque de composants ───────── */\n.ci-svg { display: block; flex: none; }\n/* Palette flottante */\n.bk-floating-tools-grip { display: grid; place-items: center; }\n.bk-floating-tools-grip .ci-svg { width: 14px; height: 14px; }\n.bk-floating-tools-caption { display: inline-flex; align-items: center; gap: 6px; }\n.bk-floating-tools-caption .ci-svg { width: 15px; height: 15px; color: #64748b; }\n.bk-floating-tools-close .rb-svg { width: 14px; height: 14px; }\n.bk-floating-tools-restore > span:first-child { display: grid; place-items: center; }\n.bk-floating-tools-restore .ci-svg { width: 16px; height: 16px; }\n.bk-floating-tools-sep { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; margin: 4px 0 0; color: #94a3b8; cursor: default; }\n.bk-floating-tools-sep:first-child { margin-top: 0; }\n.bk-floating-tools-sep::after { content: \"\"; flex: 1; height: 1px; background: #e2e8f0; }\n.bk-floating-tools-sep .ci-svg { width: 13px; height: 13px; }\n/* Bibliothèque */\n.catalog-expand .rb-svg { width: 12px; height: 12px; }\n.catalog-category-icon .ci-svg { width: 15px; height: 15px; }\n.component-icon .ci-svg { width: 20px; height: 20px; }\n.catalog-available-filter button { display: inline-flex; align-items: center; gap: 4px; }\n.catalog-available-filter button .rb-svg { width: 13px; height: 13px; }\n/* Panneau Propriétés : type du composant */\n.prop-type { display: flex; align-items: center; gap: 8px; }\n.prop-type .ci-svg, .prop-type .rb-svg { width: 18px; height: 18px; color: var(--blue, #2563eb); }\n:where(:root[data-studio-palette]) .bk-floating-tools-sep::after { background: var(--line); }\n:where(:root[data-studio-palette]) .bk-floating-tools-sep { color: var(--muted); }\n\n/* BERKIOS PYTHON — catalogue de bibliothèques dans Sources de données */\n.python-library-panel{margin-top:22px;padding-top:16px;border-top:1px solid #e9edf4}.python-library-panel>.empty-source{line-height:1.6}.python-library-panel .source-notice{overflow-wrap:anywhere}.python-library-panel .source-entry{align-items:flex-start}.python-library-panel .source-kind{min-width:28px;text-align:center}.python-library-panel code{font-size:9px;background:#f1f3f8;padding:2px 4px;border-radius:4px}.python-library-panel button:disabled{opacity:.45;cursor:not-allowed}\n\n/* ── Défilement de l'interface : repères de l'éditeur (v0.7.353) ──\n   Calque placé derrière les composants (z-index négatif dans le contexte d'empilement du canevas) ; il ne capte aucun clic. */\n.scroll-guides { position: absolute; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; font-family: \"Segoe UI\", system-ui, sans-serif; }\n.scroll-guides .sg-slack { position: absolute; background: repeating-linear-gradient(135deg, rgba(81, 72, 215, .07) 0 8px, rgba(81, 72, 215, .14) 8px 16px); }\n.scroll-guides .sg-view { position: absolute; box-sizing: border-box; border: calc(2px * var(--z, 1)) dashed #5148d7; }\n.scroll-guides .sg-page { position: absolute; border: 0 dashed rgba(81, 72, 215, .55); }\n.scroll-guides .sg-page-h { left: 0; border-top-width: calc(1px * var(--z, 1)); }\n.scroll-guides .sg-page-v { top: 0; border-left-width: calc(1px * var(--z, 1)); }\n.scroll-guides .sg-end { position: absolute; border: 0 solid #0e9f6e; }\n.scroll-guides .sg-end-h { left: 0; border-top-width: calc(2px * var(--z, 1)); }\n.scroll-guides .sg-end-v { top: 0; border-left-width: calc(2px * var(--z, 1)); }\n.scroll-guides span { position: absolute; padding: calc(2px * var(--z, 1)) calc(8px * var(--z, 1)); font-size: calc(11px * var(--z, 1)); line-height: 1.3; white-space: nowrap; border-radius: calc(4px * var(--z, 1)); color: #fff; background: #5148d7; }\n.scroll-guides .sg-view > span { left: calc(6px * var(--z, 1)); top: calc(6px * var(--z, 1)); }\n.scroll-guides .sg-page > span { left: calc(6px * var(--z, 1)); top: calc(4px * var(--z, 1)); background: rgba(81, 72, 215, .75); }\n.scroll-guides .sg-page-v > span { left: calc(6px * var(--z, 1)); top: calc(4px * var(--z, 1)); }\n.scroll-guides .sg-end > span { background: #0e9f6e; left: calc(6px * var(--z, 1)); top: calc(4px * var(--z, 1)); }\n#store-dialog .build-card { max-height: 90vh; overflow-y: auto; }\n#store-dialog textarea, #store-dialog select, #store-dialog input { box-sizing: border-box; width: 100%; font: inherit; }\n#store-dialog textarea { padding: 8px 10px; border: 1px solid #d0d5dd; border-radius: 8px; resize: vertical; }\n#store-dialog details .bd-folder-row { margin-top: 8px; }\n\n/* Éditeur de code : présentation moderne */\n.code-workspace .code-workspace-header { min-height: 56px; padding-block: 8px; }\n.code-workspace .code-brand-icon { border-radius: 10px; }\n.code-workspace-actions button, .code-workspace-actions select { border-radius: 8px; min-height: 34px; cursor: pointer; }\n.code-kind { font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 99px; border: 1px solid currentColor; }\n.code-workspace .code-snippet-toolbar { flex-wrap: nowrap; overflow-x: auto; gap: 6px; scrollbar-width: thin; }\n.code-workspace .code-snippet-toolbar button { flex: 0 0 auto; border-radius: 99px; padding: 5px 12px; cursor: pointer; }\n.code-workspace button:focus-visible { outline: 2px solid #82aaff; outline-offset: 2px; }\n.code-workspace .code-curline { box-shadow: inset 2px 0 #82aaff; }";
