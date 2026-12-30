"use strict";
// Contraintes CHECK d'un champ : liste de valeurs, bornes min/max et expression libre limitée.
// L'expression est TRADUITE (jamais copiée) : seuls les champs du modèle, nombres, textes 'entre apostrophes', opérateurs
// de comparaison, AND/OR/NOT, IN, LIKE, BETWEEN, IS NULL et quelques fonctions (length, lower, upper, abs, trim) passent.
// Le résultat est donc du SQL sûr et portable (SQLite, PostgreSQL), identique sur le desktop, le Bridge et l'application Dart.
const { identOf, q } = require("./identifiers.cjs");

const MAX_EXPRESSION = 300;
const FUNCTIONS = new Set(["length", "lower", "upper", "abs", "trim"]);
const KEYWORDS = new Map([
  ["and", "AND"], ["et", "AND"], ["or", "OR"], ["ou", "OR"], ["not", "NOT"], ["non", "NOT"], ["in", "IN"], ["dans", "IN"],
  ["like", "LIKE"], ["comme", "LIKE"], ["between", "BETWEEN"], ["entre", "BETWEEN"], ["is", "IS"], ["est", "IS"], ["null", "NULL"], ["nul", "NULL"],
  ["true", "TRUE"], ["vrai", "TRUE"], ["false", "FALSE"], ["faux", "FALSE"],
]);
const NUMBER_FAMILIES = new Set(["integer", "real"]);

const sqlString = (v) => `'${String(v).replace(/'/g, "''")}'`;

/** Traduit l'expression d'un champ en SQL ; `resolve(nom)` renvoie le nom de colonne SQL d'un champ, ou undefined. Lève une Error en français. */
function translateCheckExpression(expression, resolve) {
  const text = String(expression ?? "").trim();
  if (!text) throw new Error("expression vide");
  if (text.length > MAX_EXPRESSION) throw new Error(`expression trop longue (${MAX_EXPRESSION} caractères maximum)`);
  const out = [];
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
    const num = /^\d+(?:\.\d+)?/.exec(text.slice(i));
    if (num) { out.push(num[0]); i += num[0].length; continue; }
    const op = /^(<=|>=|<>|!=|=|<|>|\+|-|\*|\/|,)/.exec(text.slice(i));
    if (op) { out.push(op[1] === "!=" ? "<>" : op[1]); i += op[1].length; continue; }
    if (ch === "(") { depth++; out.push("("); i++; continue; }
    if (ch === ")") { if (--depth < 0) throw new Error("parenthèse fermante en trop"); out.push(")"); i++; continue; }
    const word = /^[A-Za-zÀ-ÖØ-öø-ÿ_][A-Za-zÀ-ÖØ-öø-ÿ0-9_]*/.exec(text.slice(i));
    if (word) {
      const w = word[0], lw = w.toLowerCase();
      i += w.length;
      if (/^\s*\(/.test(text.slice(i)) && FUNCTIONS.has(lw)) { out.push(lw); continue; }
      const column = resolve(w);
      if (column) { out.push(q(column)); continue; }
      if (KEYWORDS.has(lw)) { out.push(KEYWORDS.get(lw)); continue; }
      throw new Error(`« ${w} » n'est ni un champ du modèle ni un mot autorisé`);
    }
    throw new Error(`caractère non autorisé « ${ch} »`);
  }
  if (depth !== 0) throw new Error("parenthèse non fermée");
  if (!out.length) throw new Error("expression vide");
  return out.join(" ");
}

/** Morceaux CHECK d'un champ : liste de valeurs, min, max, expression. Renvoie { sql, errors } (sql = null s'il n'y a rien à contrôler). */
function fieldCheck(field, family, columnName, resolve) {
  const parts = [], errors = [];
  const col = q(columnName);
  const textual = family === "text" || family === "date" || family === "time" || family === "datetime";
  if (field.type !== "AUTONUMBER" && field.type !== "FORMULA") {
    const options = Array.isArray(field.options) ? field.options.map((o) => String(o)).filter((o) => o !== "") : [];
    if (options.length) {
      if (textual) parts.push(`${col} IN (${[...new Set(options)].map(sqlString).join(", ")})`);
      else if (NUMBER_FAMILIES.has(family)) {
        const nums = [...new Set(options.map((o) => Number(String(o).replace(",", "."))))];
        if (nums.every(Number.isFinite)) parts.push(`${col} IN (${nums.join(", ")})`);
        else errors.push("la liste de valeurs d'un champ numérique ne doit contenir que des nombres");
      }
    }
    if (NUMBER_FAMILIES.has(family)) {
      const min = field.minValue, max = field.maxValue;
      if (min !== undefined && min !== null && min !== "") { if (Number.isFinite(Number(min))) parts.push(`${col} >= ${Number(min)}`); else errors.push("minimum invalide"); }
      if (max !== undefined && max !== null && max !== "") { if (Number.isFinite(Number(max))) parts.push(`${col} <= ${Number(max)}`); else errors.push("maximum invalide"); }
    }
    if (typeof field.check === "string" && field.check.trim()) {
      try { parts.push(`(${translateCheckExpression(field.check, resolve)})`); } catch (e) { errors.push(e instanceof Error ? e.message : String(e)); }
    }
  }
  return { sql: parts.length ? parts.join(" AND ") : null, errors };
}

/** Résolveur nom de champ du Studio → colonne, insensible à la casse et aux accents (même règle que identOf). */
function makeResolver(columns) {
  const byName = new Map();
  for (const c of columns) { byName.set(String(c.field.name).toLowerCase(), c.name); byName.set(identOf(c.field.name), c.name); }
  return (word) => byName.get(String(word).toLowerCase()) ?? byName.get(identOf(word));
}

module.exports = { translateCheckExpression, fieldCheck, makeResolver, MAX_EXPRESSION };
