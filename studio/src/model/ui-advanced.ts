/** Utilitaires UI avancés réutilisables par les runtimes BERKIOS (Web/Flutter). */
export type DataRow = Record<string, unknown>;
export interface GridQuery {
  query?: string;
  sortBy?: string;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}
export interface GridResult<T extends DataRow> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Filtre toutes les colonnes, trie avec comparaison numérique naturelle et pagine de façon bornée. */
export function queryDataGrid<T extends DataRow>(rows: readonly T[], options: GridQuery = {}): GridResult<T> {
  const query = (options.query ?? "").trim().toLocaleLowerCase("fr");
  const sortBy = options.sortBy;
  const direction = options.direction === "desc" ? -1 : 1;
  const pageSize = Number.isFinite(options.pageSize) ? Math.max(1, Math.min(500, Math.floor(options.pageSize!))) : 10;
  const pageRequested = Number.isFinite(options.page) ? Math.max(1, Math.floor(options.page!)) : 1;
  let result = rows.filter(row => !query || Object.values(row).some(value => String(value ?? "").toLocaleLowerCase("fr").includes(query)));
  if (sortBy) result = result.slice().sort((a, b) => {
    const av = a[sortBy], bv = b[sortBy];
    const an = typeof av === "number" ? av : Number(String(av ?? "").replace(",", "."));
    const bn = typeof bv === "number" ? bv : Number(String(bv ?? "").replace(",", "."));
    const numeric = String(av ?? "").trim() !== "" && String(bv ?? "").trim() !== "" && Number.isFinite(an) && Number.isFinite(bn);
    const cmp = numeric ? an - bn : String(av ?? "").localeCompare(String(bv ?? ""), "fr", { numeric: true, sensitivity: "base" });
    return cmp * direction;
  });
  const total = result.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageRequested, pageCount);
  return { rows: result.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, pageCount };
}

export interface CalendarEvent { date: string; title: string; description?: string; [key: string]: unknown; }
/** Filtre les événements par texte et par mois local, puis trie les dates reconnues en ordre chronologique. */
export function queryCalendarEvents<T extends CalendarEvent>(events: readonly T[], month: string, query = ""): T[] {
  const q = query.trim().toLocaleLowerCase("fr");
  const prefix = /^\d{4}-\d{2}$/.test(month) ? month : "";
  return events.filter(event => {
    const textMatch = !q || `${event.title} ${event.description ?? ""} ${event.date}`.toLocaleLowerCase("fr").includes(q);
    return textMatch && (!prefix || String(event.date).startsWith(`${prefix}-`));
  }).slice().sort((a, b) => {
    const da = Date.parse(a.date), db = Date.parse(b.date);
    if (Number.isFinite(da) && Number.isFinite(db)) return da - db;
    if (Number.isFinite(da)) return -1;
    if (Number.isFinite(db)) return 1;
    return String(a.date).localeCompare(String(b.date), "fr");
  });
}

/** Contraste WCAG 2.x (ratio entre 1 et 21). Accepte #RGB et #RRGGBB. */
export function contrastRatio(foreground: string, background: string): number | null {
  const luminance = (color: string): number | null => {
    const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
    if (!match) return null;
    let hex = match[1];
    if (hex.length === 3) hex = [...hex].map(c => c + c).join("");
    const channels = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const a = luminance(foreground), b = luminance(background);
  if (a === null || b === null) return null;
  const [lighter, darker] = a >= b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ContrastCheck { ratio: number | null; normalTextAA: boolean; largeTextAA: boolean; normalTextAAA: boolean; largeTextAAA: boolean; }
/** Résumé des seuils WCAG AA/AAA ; retourne des échecs explicites si la couleur est invalide. */
export function checkContrast(foreground: string, background: string): ContrastCheck {
  const ratio = contrastRatio(foreground, background);
  return { ratio, normalTextAA: ratio !== null && ratio >= 4.5, largeTextAA: ratio !== null && ratio >= 3, normalTextAAA: ratio !== null && ratio >= 7, largeTextAAA: ratio !== null && ratio >= 4.5 };
}

/** Produit un SVG autonome en échappant les libellés ; aucun HTML fourni par les données n'est interprété. */
export function renderBarChart(data: readonly { label: string; value: number }[], width = 640, height = 320): string {
  const w = Math.max(240, Math.min(1600, Math.floor(width)));
  const h = Math.max(160, Math.min(1200, Math.floor(height)));
  const safe = (s: string) => s.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]!);
  const values = data.slice(0, 100).map(d => ({ label: String(d.label), value: Number.isFinite(d.value) ? Math.max(0, d.value) : 0 }));
  const max = Math.max(1, ...values.map(d => d.value));
  const left = 42, right = 14, top = 18, bottom = 52;
  const plotW = w - left - right, plotH = h - top - bottom;
  const slot = plotW / Math.max(1, values.length), barW = Math.max(1, slot * 0.68);
  const bars = values.map((d, i) => {
    const bh = d.value / max * plotH, x = left + i * slot + (slot - barW) / 2, y = top + plotH - bh;
    return `<g><title>${safe(d.label)}: ${d.value}</title><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="3" fill="#2563eb"/><text x="${(x + barW / 2).toFixed(2)}" y="${h - 27}" text-anchor="middle" font-size="11" fill="currentColor">${safe(d.label.slice(0, 24))}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Graphique à barres" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><line x1="${left}" y1="${top + plotH}" x2="${w-right}" y2="${top + plotH}" stroke="currentColor" opacity=".5"/><text x="6" y="${top+5}" font-size="10" fill="currentColor">0–${max}</text>${bars || `<text x="${w/2}" y="${h/2}" text-anchor="middle" fill="currentColor">Aucune donnée</text>`}</svg>`;
}
