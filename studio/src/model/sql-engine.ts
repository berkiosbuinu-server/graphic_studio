// BERKIOS CODE — commandes SQL locales (sql-lire, sql, sql-inserer, dernier-id).
// Module pur (sans DOM, sans réseau) : analyse des arguments, mise en forme des résultats et listes de lignes.
// L'accès à la base est fourni par l'hôte (ScriptHost.sql) : Bridge en aperçu, sqflite dans l'application Flutter.
//
// Un résultat de requête est un texte JSON : un tableau d'objets (une ligne = un objet). Ce texte est accepté tel quel
// par dt-remplir, pour-chaque et « cartes … dans » ; chaque champ d'une ligne se lit avec {$ligne.champ}.

export class SqlDomainError extends Error {
  constructor(message: string) { super(message); this.name = "SqlDomainError"; }
}

/** Réponse normalisée de l'hôte. */
export interface SqlResponse {
  rows?: Array<Record<string, unknown>>;
  changes?: number;
  lastInsertRowid?: number | string | bigint | null;
}

/** Commandes transmises à l'hôte (mêmes noms que les commandes système du Bridge). */
export type SqlHostCommand = "sql-lire" | "sql-requete-parametree" | "sql-executer" | "sql-inserer";

export const MAX_SQL_ROWS = 5000;
export const MAX_LIST_ITEMS = 1000;

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function checkIdentifier(name: string, label: string): string {
  const v = name.trim();
  if (!IDENT.test(v)) throw new SqlDomainError(`${label} invalide « ${name} » : lettres, chiffres et _ uniquement, sans commencer par un chiffre.`);
  return v;
}

/** Vrai si l'instruction renvoie des lignes (SELECT, WITH, PRAGMA, ou … RETURNING). */
export function returnsRows(statement: string): boolean {
  const s = statement.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/, "");
  return /^(select|with|pragma|values)\b/i.test(s) || /\breturning\b/i.test(s);
}

const NUMERIC = /^-?\d+(\.\d+)?$/;

/** Valeur d'un paramètre : un texte reste un texte (les codes « 0042 » gardent leurs zéros) ; true/false/null ne sont pas interprétés. */
export function paramValue(text: string): string { return text; }

/** Sépare « a=1, b=2 » en paires (les virgules entre guillemets simples ou doubles font partie de la valeur). */
function splitPairs(text: string): string[] {
  const parts: string[] = []; let quote = ""; let current = "";
  for (const ch of text) {
    if (quote) { current += ch; if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") { quote = ch; current += ch; continue; }
    if (ch === ",") { parts.push(current); current = ""; continue; }
    current += ch;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter((p) => p !== "");
}

function unquote(v: string): string {
  const t = v.trim();
  return t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) ? t.slice(1, -1) : t;
}

/** Filtres ou données : objet JSON {"col":"valeur"} ou texte « col=valeur, col2=valeur2 ». Les clés sont validées comme identifiants. */
export function parseAssignments(text: string, label: string): Record<string, unknown> {
  const raw = text.trim();
  if (raw === "") return {};
  const out: Record<string, unknown> = {};
  if (raw.startsWith("{")) {
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw new SqlDomainError(`${label} : JSON invalide (attendu {"colonne":"valeur"}).`); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SqlDomainError(`${label} : un objet JSON est attendu.`);
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      checkIdentifier(k, "Nom de colonne");
      if (v !== null && typeof v === "object") throw new SqlDomainError(`${label} : la valeur de « ${k} » doit être un texte, un nombre, un booléen ou null.`);
      out[k] = typeof v === "boolean" ? (v ? 1 : 0) : v;
    }
    return out;
  }
  for (const pair of splitPairs(raw)) {
    const at = pair.indexOf("=");
    if (at <= 0) throw new SqlDomainError(`${label} : « ${pair} » n'est pas de la forme colonne=valeur.`);
    out[checkIdentifier(pair.slice(0, at), "Nom de colonne")] = unquote(pair.slice(at + 1));
  }
  return out;
}

/** Données d'une insertion : objet JSON, « col=valeur, … », ou « col1, col2 » suivi des valeurs dans l'ordre. */
export function parseInsertData(spec: string, positional: string[]): Record<string, unknown> {
  const raw = spec.trim();
  if (raw.startsWith("{") || raw.includes("=")) {
    if (positional.length) throw new SqlDomainError("Avec « colonne=valeur » ou un objet JSON, n'ajoutez pas de valeurs séparées.");
    const data = parseAssignments(raw, "Données");
    if (!Object.keys(data).length) throw new SqlDomainError("Au moins une colonne est requise.");
    return data;
  }
  const columns = raw.split(",").map((c) => checkIdentifier(c, "Nom de colonne"));
  if (columns.length !== positional.length) throw new SqlDomainError(`${columns.length} colonne(s) annoncée(s) (${columns.join(", ")}) mais ${positional.length} valeur(s) reçue(s).`);
  return Object.fromEntries(columns.map((c, i) => [c, positional[i]]));
}

/** Rend les lignes sous forme de texte JSON (tableau d'objets). BigInt → nombre ou texte, Uint8Array → texte hexadécimal. */
export function formatRows(rows: ReadonlyArray<Record<string, unknown>>): string {
  if (rows.length > MAX_SQL_ROWS) throw new SqlDomainError(`Trop de lignes : ${rows.length} (limite ${MAX_SQL_ROWS}). Ajoutez une clause LIMIT.`);
  return JSON.stringify(rows.map((r) => ({ ...r })), (_k, v) => {
    if (typeof v === "bigint") return Number.isSafeInteger(Number(v)) ? Number(v) : v.toString();
    if (v instanceof Uint8Array) return Array.from(v, (b) => b.toString(16).padStart(2, "0")).join("");
    return v;
  });
}

/** Texte → éléments de liste. Un tableau JSON donne un élément par entrée (un objet reste un texte JSON) ; sinon liste séparée par des virgules. */
export function listItems(text: string): string[] {
  const t = text.trim();
  if (t === "") return [];
  if (t.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(t);
      if (Array.isArray(parsed)) return parsed.map((x) => (x !== null && typeof x === "object" ? JSON.stringify(x) : x === null ? "" : String(x)));
    } catch { /* pas du JSON : liste ordinaire */ }
  }
  return t.split(",").map((s) => s.trim()).filter((s) => s !== "");
}

/** Champs d'un élément « objet JSON » : { champ: valeur texte }. Un élément qui n'est pas un objet n'a aucun champ. */
export function itemFields(item: string): Record<string, string> {
  const t = item.trim();
  if (!t.startsWith("{")) return {};
  try {
    const o: unknown = JSON.parse(t);
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (!IDENT.test(k)) continue;
      out[k] = v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    }
    return out;
  } catch { return {}; }
}

/** Écrit un élément dans la variable de boucle, plus un champ par colonne (« $client.nom ») lorsque l'élément est un objet JSON. */
export function setLoopItem(set: (name: string, value: string) => void, variable: string, item: string, previousFields: string[]): string[] {
  set(variable, item);
  const fields = itemFields(item);
  const names = Object.keys(fields);
  for (const stale of previousFields) if (!(stale in fields)) set(`${variable}.${stale}`, "");
  for (const name of names) set(`${variable}.${name}`, fields[name]);
  return names;
}

/** Identifiant de la dernière ligne insérée (état de l'exécution courante). */
export function normalizeRowId(value: unknown): string {
  if (value === null || value === undefined) return "";
  return typeof value === "bigint" ? value.toString() : String(value);
}

export { NUMERIC as NUMERIC_TEXT };
