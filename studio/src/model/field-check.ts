/**
 * Contraintes CHECK d'un champ (liste de valeurs, minimum/maximum, expression) — côté Studio.
 * Reprend à l'identique la traduction de data-core/src/checks.cjs (le test tests/field-check.test.ts compare les deux) :
 * le Concepteur de base refuse ainsi dès la saisie une expression que le Bridge ou l'application exportée ignorerait.
 */
import type { DataModelField } from "./project.ts";

export const MAX_CHECK_EXPRESSION = 300;
const FUNCTIONS = new Set(["length", "lower", "upper", "abs", "trim"]);
const KEYWORDS = new Map<string, string>([
  ["and", "AND"], ["et", "AND"], ["or", "OR"], ["ou", "OR"], ["not", "NOT"], ["non", "NOT"], ["in", "IN"], ["dans", "IN"],
  ["like", "LIKE"], ["comme", "LIKE"], ["between", "BETWEEN"], ["entre", "BETWEEN"], ["is", "IS"], ["est", "IS"], ["null", "NULL"], ["nul", "NULL"],
  ["true", "TRUE"], ["vrai", "TRUE"], ["false", "FALSE"], ["faux", "FALSE"],
]);
/** Types qui n'acceptent ni liste de valeurs ni CHECK. */
export const NO_CHECK_TYPES = new Set<string>(["AUTONUMBER", "FORMULA", "BOOLEAN", "boolean", "FILE", "IMAGE", "JSON"]);
export const NUMERIC_TYPES = new Set<string>(["INTEGER", "DECIMAL", "CURRENCY", "PERCENTAGE", "number"]);

/** « Prénom du client » → « prenom_du_client » (même règle que data-core/src/identifiers.cjs). */
export function identOf(name: string, fallback = "x"): string {
  let s = String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!s) s = String(fallback).replace(/[^a-z0-9_]+/gi, "_").toLowerCase() || "x";
  if (/^[0-9]/.test(s)) s = "c_" + s;
  return s.slice(0, 60);
}

const quote = (id: string) => `"${id.replace(/"/g, '""')}"`;
const sqlString = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** Traduit l'expression en SQL ; `resolve(mot)` renvoie la colonne d'un champ. Lève une Error en français. */
export function translateCheckExpression(expression: string, resolve: (word: string) => string | undefined): string {
  const text = String(expression ?? "").trim();
  if (!text) throw new Error("expression vide");
  if (text.length > MAX_CHECK_EXPRESSION) throw new Error(`expression trop longue (${MAX_CHECK_EXPRESSION} caractères maximum)`);
  const out: string[] = [];
  let depth = 0, i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "'") {
      let j = i + 1, value = "";
      for (;;) {
        if (j >= text.length) throw new Error("texte non fermé (apostrophe manquante)");
        if (text[j] === "'") { if (text[j + 1] === "'") { value += "'"; j += 2; continue; } break; }
        value += text[j++];
      }
      out.push(sqlString(value)); i = j + 1; continue;
    }
    const rest = text.slice(i);
    const num = /^\d+(?:\.\d+)?/.exec(rest);
    if (num) { out.push(num[0]); i += num[0].length; continue; }
    const op = /^(<=|>=|<>|!=|=|<|>|\+|-|\*|\/|,)/.exec(rest);
    if (op) { out.push(op[1] === "!=" ? "<>" : op[1]); i += op[1].length; continue; }
    if (ch === "(") { depth++; out.push("("); i++; continue; }
    if (ch === ")") { if (--depth < 0) throw new Error("parenthèse fermante en trop"); out.push(")"); i++; continue; }
    const word = /^[A-Za-zÀ-ÖØ-öø-ÿ_][A-Za-zÀ-ÖØ-öø-ÿ0-9_]*/.exec(rest);
    if (word) {
      const w = word[0], lw = w.toLowerCase();
      i += w.length;
      if (/^\s*\(/.test(text.slice(i)) && FUNCTIONS.has(lw)) { out.push(lw); continue; }
      const column = resolve(w);
      if (column) { out.push(quote(column)); continue; }
      const keyword = KEYWORDS.get(lw);
      if (keyword) { out.push(keyword); continue; }
      throw new Error(`« ${w} » n'est ni un champ du modèle ni un mot autorisé`);
    }
    throw new Error(`caractère non autorisé « ${ch} »`);
  }
  if (depth !== 0) throw new Error("parenthèse non fermée");
  if (!out.length) throw new Error("expression vide");
  return out.join(" ");
}

/** Résolveur nom de champ → colonne, insensible à la casse et aux accents. */
export function fieldResolver(fields: ReadonlyArray<Pick<DataModelField, "name">>): (word: string) => string | undefined {
  const byName = new Map<string, string>();
  for (const f of fields) { const col = identOf(f.name, "champ"); byName.set(f.name.toLowerCase(), col); byName.set(col, col); }
  return (word) => byName.get(word.toLowerCase()) ?? byName.get(identOf(word));
}

/** Problème d'un champ (liste de valeurs, bornes, expression) ou `null`. */
export function validateFieldCheck(field: DataModelField, fields: ReadonlyArray<DataModelField>): string | null {
  if (NO_CHECK_TYPES.has(field.type)) return null;
  const numeric = NUMERIC_TYPES.has(field.type);
  if (numeric && field.options?.length && field.options.some((o) => !Number.isFinite(Number(String(o).replace(",", "."))))) return `Le champ « ${field.name} » est numérique : sa liste de valeurs ne peut contenir que des nombres.`;
  const min = field.minValue, max = field.maxValue;
  if (min !== undefined && !Number.isFinite(min)) return `Le minimum du champ « ${field.name} » doit être un nombre.`;
  if (max !== undefined && !Number.isFinite(max)) return `Le maximum du champ « ${field.name} » doit être un nombre.`;
  if (min !== undefined && max !== undefined && min > max) return `Le champ « ${field.name} » : le minimum (${min}) dépasse le maximum (${max}).`;
  if (field.check?.trim()) {
    try { translateCheckExpression(field.check, fieldResolver(fields)); }
    catch (e) { return `Le CHECK du champ « ${field.name} » est refusé : ${e instanceof Error ? e.message : e}.`; }
  }
  return null;
}
