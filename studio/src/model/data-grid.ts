/** Données statiques d’un tableau (DataGrid sans modèle) et conversion de valeurs saisies dans les cellules. */
export type GridRecord = Record<string, unknown> & { __recordId: string };

export const parseGridRows = (text: string | undefined): string[][] =>
  (text ?? "").split(/\r?\n/).filter((line) => line.trim() !== "").slice(0, 1000).map((line) => line.split(/;|\t/).map((cell) => cell.trim()));

/** Colonnes : celles configurées, sinon « Colonne 1… » selon la ligne la plus large. */
export function gridColumns(configured: string[] | undefined, rows: string[][]): string[] {
  const named = (configured ?? []).map((c) => c.trim()).filter(Boolean);
  if (named.length) return named;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return Array.from({ length: width }, (_, i) => `Colonne ${i + 1}`);
}

export function gridRecords(configured: string[] | undefined, text: string | undefined): GridRecord[] {
  const rows = parseGridRows(text);
  const columns = gridColumns(configured, rows);
  return rows.map((row, index) => ({ ...Object.fromEntries(columns.map((column, i) => [column, row[i] ?? ""])), __recordId: `row-${index}` }));
}

const NUMERIC = new Set(["INTEGER", "DECIMAL", "CURRENCY", "PERCENTAGE", "number"]);
/** Convertit le texte saisi selon le type du champ ; renvoie le texte tel quel s’il n’est pas convertible (la validation du modèle signalera l’erreur). */
export function coerceCellValue(raw: string, fieldType: string | undefined): unknown {
  const text = raw.trim();
  if (fieldType && NUMERIC.has(fieldType)) {
    if (text === "") return "";
    const n = Number(text.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : raw;
  }
  if (fieldType === "BOOLEAN" || fieldType === "boolean") return /^(true|vrai|oui|1)$/i.test(text);
  return raw;
}
