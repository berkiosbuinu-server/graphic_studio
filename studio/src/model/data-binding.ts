/** Helpers sûrs pour relier des formulaires aux API REST sans dépendance externe. */
export type JsonRecord = Record<string, unknown>;

export function normalizeApiRows(value: unknown): JsonRecord[] {
  let candidate: unknown = value;
  if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
    const obj = candidate as JsonRecord;
    candidate = obj.items ?? obj.results ?? obj.data ?? obj.records ?? obj.clients ?? obj.products ?? obj.sales ?? candidate;
  }
  if (!Array.isArray(candidate)) return candidate && typeof candidate === "object" ? [candidate as JsonRecord] : [];
  return candidate.filter((item): item is JsonRecord => !!item && typeof item === "object" && !Array.isArray(item));
}

export function interpolateTemplate(template: string, values: Record<string, string | boolean>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_match, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`Champ de formulaire introuvable : ${key}`);
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r");
  });
}

export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((item) => item && typeof item === "object" && typeof (item as Record<string, unknown>).name === "string" && typeof (item as Record<string, unknown>).dataUrl === "string")) {
        const names = parsed.map((item) => (item as Record<string, unknown>).name as string);
        return `${names.length} pièce(s) jointe(s) : ${names.join(", ")}`;
      }
    } catch { /* une chaîne qui n'est pas du JSON reste affichée telle quelle */ }
  }
  return String(value);
}

/** Remplacement pour les URL : chaque valeur est encodée comme un segment URL. */
export function interpolateUrlTemplate(template: string, values: Record<string, string | boolean>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_match, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`Champ de formulaire introuvable : ${key}`);
    return encodeURIComponent(String(value));
  });
}
