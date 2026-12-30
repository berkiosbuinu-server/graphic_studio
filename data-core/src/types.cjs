"use strict";
const { BerkiosDataError } = require("./errors.cjs");
// Correspondance types de champs du Studio → colonnes SQL, conversions et validation.
// La validation reprend EXACTEMENT les règles du Studio : un serveur ApiBerkios ne doit jamais faire confiance au client.

const FAMILY = {
  TEXT: "text", string: "text", EMAIL: "text", PHONE: "text", HYPERLINK: "text", DROPDOWN: "text", IMAGE: "text", FILE: "text", FORMULA: "text", JSON: "json",
  INTEGER: "integer", AUTONUMBER: "integer",
  DECIMAL: "real", CURRENCY: "real", PERCENTAGE: "real", number: "real",
  BOOLEAN: "boolean", boolean: "boolean",
  DATE: "date", date: "date", TIME: "time", DATETIME: "datetime",
};
const familyOf = (type) => FAMILY[type] || "text";

const SQL_TYPES = {
  sqlite:   { text: "TEXT", json: "TEXT", integer: "INTEGER", real: "REAL", boolean: "INTEGER", date: "TEXT", time: "TEXT", datetime: "TEXT" },
  postgres: { text: "TEXT", json: "JSONB", integer: "BIGINT", real: "DOUBLE PRECISION", boolean: "BOOLEAN", date: "DATE", time: "TIME", datetime: "TIMESTAMPTZ" },
};
function sqlTypeOf(fieldType, dialect = "sqlite") {
  const table = SQL_TYPES[dialect];
  if (!table) throw new Error(`Dialecte SQL inconnu : ${dialect}`);
  if (dialect === "postgres" && fieldType === "CURRENCY") return "NUMERIC(18,2)";
  return table[familyOf(fieldType)];
}

const isBlank = (v) => v === undefined || v === null || v === "";

/** Valeur du Studio → valeur stockée. Les valeurs vides deviennent NULL. */
function toDb(field, value) {
  if (isBlank(value)) return null;
  switch (familyOf(field.type)) {
    case "integer": return Math.trunc(Number(value));
    case "real": return Number(value);
    case "boolean": {
      if (value === true || value === 1 || /^(true|1|oui|yes|vrai)$/i.test(String(value))) return 1;
      if (value === false || value === 0 || /^(false|0|non|no|faux)$/i.test(String(value))) return 0;
      throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être un booléen.`);
    }
    case "json": return typeof value === "string" ? value : JSON.stringify(value);
    default: return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}
/** Valeur stockée → valeur renvoyée au Studio. */
function fromDb(field, value) {
  if (value === null || value === undefined) return null;
  if (familyOf(field.type) === "boolean") return value === 1 || value === true || value === "1";
  return value;
}

/** Règles de validation du Studio (types, obligation, liste de valeurs). Lève une Error en français. */
function validateValues(model, values) {
  for (const field of model.fields || []) {
    if (field.type === "AUTONUMBER") continue;
    const raw = values[field.name];
    if (field.required && isBlank(raw)) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » est obligatoire.`);
    if (isBlank(raw)) continue;
    const text = String(raw);
    switch (field.type) {
      case "INTEGER":
        if (!Number.isInteger(Number(raw))) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être un nombre entier.`);
        break;
      case "DECIMAL": case "CURRENCY": case "PERCENTAGE": case "number":
        if (typeof raw === "boolean" || !Number.isFinite(Number(raw))) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être un nombre.`);
        break;
      case "EMAIL":
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw new BerkiosDataError("VALIDATION", `L’adresse e-mail du champ « ${field.name} » est invalide.`);
        break;
      case "JSON":
        if (typeof raw === "string") { try { JSON.parse(raw); } catch { throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit contenir un JSON valide.`); } }
        break;
      default: break;
    }
    // Liste de valeurs : valable pour tout type (listes de choix, mais aussi texte, entier…).
    if (Array.isArray(field.options) && field.options.length && !field.options.some((o) => String(o) === text || (familyOf(field.type) !== "text" && Number(o) === Number(raw) && String(o).trim() !== ""))) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être l’une des valeurs proposées.`);
    if (["integer", "real"].includes(familyOf(field.type))) {
      const n = Number(raw);
      if (field.minValue !== undefined && field.minValue !== null && field.minValue !== "" && n < Number(field.minValue)) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être supérieur ou égal à ${field.minValue}.`);
      if (field.maxValue !== undefined && field.maxValue !== null && field.maxValue !== "" && n > Number(field.maxValue)) throw new BerkiosDataError("VALIDATION", `Le champ « ${field.name} » doit être inférieur ou égal à ${field.maxValue}.`);
    }
  }
}

module.exports = { familyOf, sqlTypeOf, toDb, fromDb, validateValues, isBlank };
