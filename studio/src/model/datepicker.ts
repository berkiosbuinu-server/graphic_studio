// BERKIOS GRAPHIC v0.7.309 — composant « Sélecteur de date » moderne (DatePicker : 5 styles, responsive, piloté par le code).
//
// Module pur : sans DOM global, sans eval, sans dépendance. Il contient
//   • le calcul de dates (jours civils, sans fuseau horaire : « 2026-12-25 » reste « 2026-12-25 » partout) ;
//   • le modèle du sélecteur (valeur, plage, limites, jours désactivés, repères, navigation, molettes, listes) ;
//   • les opérations appelées par les commandes BERKIOS CODE « dp-* » (voir runDatePickerOp) ;
//   • le rendu HTML des 5 styles (renderDatePicker) et un répartiteur d'événements unique (dpDispatch) que le Studio et le site web partagent :
//     chaque hôte traduit seulement un événement du navigateur en appel dpDispatch, puis redessine.
//
// Convention : toutes les valeurs affichées sont échappées ; les dates s'échangent au format ISO « AAAA-MM-JJ » ; langues : fr et en.

export class DatePickerError extends Error {}
const fail = (message: string): never => { throw new DatePickerError(message); };

// ───────────────────────────── types ─────────────────────────────
export const DP_STYLES = ["popup", "inline", "strip", "wheel", "fields"] as const;
export type DpStyle = (typeof DP_STYLES)[number];
export type DpMode = "single" | "range";
export type DpDensity = "compact" | "normal" | "comfortable";
export type DpView = "days" | "months" | "years";
export type DpPart = "day" | "month" | "year";
export const DP_STYLE_LABELS: Record<DpStyle, string> = {
  popup: "Déroulant (champ + calendrier)",
  inline: "Calendrier intégré",
  strip: "Bande de semaine",
  wheel: "Molettes",
  fields: "Listes jour / mois / année",
};

/** Taille et libellé proposés à la création d'un composant de chaque style (le Studio les réapplique au changement de style si l'utilisateur n'a pas redimensionné). */
export const DP_DEFAULT_SIZE: Record<DpStyle, { w: number; h: number }> = {
  popup: { w: 300, h: 74 }, inline: { w: 320, h: 392 }, strip: { w: 440, h: 168 }, wheel: { w: 300, h: 258 }, fields: { w: 360, h: 96 },
};
export const DP_DEFAULT_TEXT: Record<DpStyle, string> = { popup: "Date", inline: "Choisir une date", strip: "", wheel: "", fields: "Date" };

export interface DpOptions {
  style: DpStyle;
  mode: DpMode;
  /** Langue : « fr-FR », « en-US »… (seuls fr et en sont pris en charge). */
  locale: string;
  /** Format d'affichage : jetons yyyy yy MMMM MMM MM M dddd ddd dd d, texte libre entre crochets [le]. */
  format: string;
  /** 0 = dimanche … 6 = samedi. */
  firstDay: number;
  weekNumbers: boolean;
  todayButton: boolean;
  clearButton: boolean;
  shortcuts: boolean;
  readOnly: boolean;
  placeholder: string;
  /** Couleur d'accent (#rrggbb). */
  accent: string;
  density: DpDensity;
  /** Date minimale / maximale (ISO, vide = sans limite). */
  min: string;
  max: string;
  yearMin: number;
  yearMax: number;
  /** Nombre de jours de la bande de semaine (3 à 14). */
  stripDays: number;
  /** Jours de la semaine désactivés (0 = dimanche … 6 = samedi). */
  disabledWeekdays: number[];
}
export interface DpMark { label: string; color: string }
export interface Ymd { y: number; m: number; d: number }

// ───────────────────────────── langues ─────────────────────────────
interface DpUi {
  placeholder: string; placeholderRange: string; open: string; calendar: string; today: string; clear: string;
  prevMonth: string; nextMonth: string; prevYear: string; nextYear: string; prevYears: string; nextYears: string; prevWeek: string; nextWeek: string;
  chooseView: string; week: string; day: string; month: string; year: string; none: string; selection: string; from: string; to: string; pickEnd: string;
  tomorrow: string; inWeek: string; last7: string; last30: string; thisMonth: string; unavailable: string; wheelHint: string; longFormat: string;
}
interface DpLocale {
  code: string; months: string[]; monthsShort: string[]; days: string[]; daysShort: string[]; daysMin: string[];
  defaultFormat: string; firstDay: number; ui: DpUi;
}
const FR: DpLocale = {
  code: "fr",
  months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  monthsShort: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  days: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
  daysShort: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."],
  daysMin: ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"],
  defaultFormat: "dd/MM/yyyy", firstDay: 1,
  ui: {
    placeholder: "Choisir une date", placeholderRange: "Choisir une période", open: "Ouvrir le calendrier", calendar: "Calendrier", today: "Aujourd'hui", clear: "Effacer",
    prevMonth: "Mois précédent", nextMonth: "Mois suivant", prevYear: "Année précédente", nextYear: "Année suivante", prevYears: "Années précédentes", nextYears: "Années suivantes",
    prevWeek: "Semaine précédente", nextWeek: "Semaine suivante", chooseView: "Choisir le mois ou l'année", week: "Sem.", day: "Jour", month: "Mois", year: "Année",
    none: "Aucune date choisie", selection: "Sélection", from: "Du", to: "au", pickEnd: "Choisissez la date de fin.",
    tomorrow: "Demain", inWeek: "Dans 1 semaine", last7: "7 derniers jours", last30: "30 derniers jours", thisMonth: "Ce mois-ci", unavailable: "Date non disponible",
    wheelHint: "Flèches haut/bas ou molette pour changer", longFormat: "dddd d MMMM yyyy",
  },
};
const EN: DpLocale = {
  code: "en",
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  daysShort: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  daysMin: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  defaultFormat: "MM/dd/yyyy", firstDay: 0,
  ui: {
    placeholder: "Pick a date", placeholderRange: "Pick a period", open: "Open calendar", calendar: "Calendar", today: "Today", clear: "Clear",
    prevMonth: "Previous month", nextMonth: "Next month", prevYear: "Previous year", nextYear: "Next year", prevYears: "Previous years", nextYears: "Next years",
    prevWeek: "Previous week", nextWeek: "Next week", chooseView: "Choose month or year", week: "Wk", day: "Day", month: "Month", year: "Year",
    none: "No date selected", selection: "Selected", from: "From", to: "to", pickEnd: "Pick the end date.",
    tomorrow: "Tomorrow", inWeek: "In 1 week", last7: "Last 7 days", last30: "Last 30 days", thisMonth: "This month", unavailable: "Date not available",
    wheelHint: "Up/down arrows or wheel to change", longFormat: "dddd, MMMM d, yyyy",
  },
};
export function localeOf(code: string): DpLocale {
  const lang = String(code || "fr").toLowerCase().split(/[-_]/)[0];
  if (lang === "fr") return FR;
  if (lang === "en") return EN;
  return fail("Langue non prise en charge : « " + code + " ». Langues disponibles : fr (fr-FR) et en (en-US).");
}

// ───────────────────────────── calcul de dates (jours civils) ─────────────────────────────
const MIN_YEAR = 1000, MAX_YEAR = 9999;
const pad = (n: number, w = 2): string => String(Math.abs(Math.trunc(n))).padStart(w, "0");
const norm = (s: string): string => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const toIso = (y: number, m: number, d: number): string => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
export function daysInMonth(y: number, m: number): number {
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
/** « AAAA-MM-JJ » → { y, m (1-12), d }, ou null si le texte n'est pas une date réelle. */
export function parseIso(s: string): Ymd | null {
  const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ""));
  if (!mt) return null;
  const y = Number(mt[1]), m = Number(mt[2]), d = Number(mt[3]);
  if (y < MIN_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}
/** Numéro de jour depuis le 1970-01-01 (algorithme des jours civils). */
function dayNumber(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function fromDayNumber(z0: number): Ymd {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}
const numOf = (iso: string): number => { const p = parseIso(iso); return p ? dayNumber(p.y, p.m, p.d) : NaN; };
const isoOfNum = (n: number): string => { const p = fromDayNumber(n); return toIso(p.y, p.m, p.d); };
/** 0 = dimanche … 6 = samedi. */
export function weekdayOf(iso: string): number { return (((numOf(iso) % 7) + 7 + 4) % 7); }
export function addDays(iso: string, n: number): string { return isoOfNum(numOf(iso) + Math.trunc(n)); }
export function addMonths(iso: string, n: number): string {
  const p = parseIso(iso); if (!p) return iso;
  const total = p.y * 12 + (p.m - 1) + Math.trunc(n);
  const y = Math.floor(total / 12), m = total - y * 12 + 1;
  return toIso(y, m, Math.min(p.d, daysInMonth(y, m)));
}
export const diffDays = (a: string, b: string): number => numOf(b) - numOf(a);
export function startOfWeek(iso: string, firstDay: number): string { return addDays(iso, -((weekdayOf(iso) - firstDay + 7) % 7)); }
/** Numéro de semaine ISO 8601. */
export function isoWeekOf(iso: string): number {
  const z = numOf(iso), wd = (weekdayOf(iso) + 6) % 7;
  const thursday = z - wd + 3, ty = fromDayNumber(thursday).y;
  return Math.floor((thursday - dayNumber(ty, 1, 1)) / 7) + 1;
}
/** Mois entiers écoulés entre deux dates (a ≤ b). */
function wholeMonths(a: string, b: string): number {
  const pa = parseIso(a)!, pb = parseIso(b)!;
  let n = (pb.y - pa.y) * 12 + (pb.m - pa.m);
  if (pb.d < pa.d) n--;
  return Math.max(0, n);
}

// ───────────────────────────── formats et lecture de texte ─────────────────────────────
const FORMAT_PRESETS: Record<string, string> = { court: "", short: "", moyen: "d MMM yyyy", medium: "d MMM yyyy", iso: "yyyy-MM-dd" };
/** Accepte les jetons français JJ/AAAA (« JJ/MM/AAAA ») et les mots court, moyen, long, iso. */
export function resolveFormat(spec: string, loc: DpLocale): string {
  const raw = String(spec ?? "").trim();
  if (!raw) return loc.defaultFormat;
  const key = norm(raw);
  if (key === "long") return loc.ui.longFormat;
  if (key in FORMAT_PRESETS) return FORMAT_PRESETS[key] || loc.defaultFormat;
  const f = raw.replace(/AAAA/g, "yyyy").replace(/AA/g, "yy").replace(/JJJJ/g, "dddd").replace(/JJJ/g, "ddd").replace(/JJ/g, "dd");
  if (f.length > 60) fail("Format de date trop long (60 caractères au plus).");
  if (!/yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/.test(f.replace(/\[[^\]]*\]/g, ""))) fail("Format de date inconnu : « " + raw + " ». Exemples : JJ/MM/AAAA, yyyy-MM-dd, d MMMM yyyy, long.");
  return f;
}
export function formatDate(iso: string, format: string, loc: DpLocale = FR): string {
  const p = parseIso(iso); if (!p) return "";
  const wd = weekdayOf(iso);
  return format.replace(/\[([^\]]*)\]|yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/g, (tok: string, lit: string | undefined) => {
    if (lit !== undefined) return lit;
    switch (tok) {
      case "yyyy": return pad(p.y, 4);
      case "yy": return pad(p.y % 100);
      case "MMMM": return loc.months[p.m - 1];
      case "MMM": return loc.monthsShort[p.m - 1];
      case "MM": return pad(p.m);
      case "M": return String(p.m);
      case "dddd": return loc.days[wd];
      case "ddd": return loc.daysShort[wd];
      case "dd": return pad(p.d);
      case "d": return String(p.d);
      default: return tok;
    }
  });
}
const monthIndexByName = (name: string): number => {
  const n = norm(name).replace(/\.$/, "");
  for (const loc of [FR, EN]) {
    const full = loc.months.findIndex((x) => norm(x) === n);
    if (full >= 0) return full + 1;
    const short = loc.monthsShort.findIndex((x) => norm(x).replace(/\.$/, "") === n);
    if (short >= 0) return short + 1;
  }
  return 0;
};
const UNITS: Record<string, "d" | "w" | "m" | "y"> = {
  "": "d", j: "d", jour: "d", jours: "d", d: "d", day: "d", days: "d",
  s: "w", sem: "w", semaine: "w", semaines: "w", w: "w", week: "w", weeks: "w",
  m: "m", mois: "m", month: "m", months: "m",
  a: "y", an: "y", ans: "y", annee: "y", annees: "y", y: "y", year: "y", years: "y",
};
function shiftBy(iso: string, n: number, unit: "d" | "w" | "m" | "y"): string {
  return unit === "d" ? addDays(iso, n) : unit === "w" ? addDays(iso, n * 7) : unit === "m" ? addMonths(iso, n) : addMonths(iso, n * 12);
}
/**
 * Lit une date saisie ou écrite dans un script : 2026-12-25, 25/12/2026 (ou 12/25/2026 en anglais), « 25 décembre 2026 », « vendredi 25 décembre 2026 »,
 * « December 25, 2026 », aujourd'hui, demain, hier, +7, -3 jours, +2 semaines, +1 mois. Retourne l'ISO, ou « » pour un texte vide.
 */
export function parseDateText(text: string, today: string, loc: DpLocale = FR): string {
  const raw = String(text ?? "").trim();
  if (!raw) return "";
  const w = norm(raw).replace(/’/g, "'");
  const bad = (): never => fail(`« ${raw} » n'est pas une date valide.`);
  const make = (y: number, m: number, d: number): string => {
    if (y < 100) y += y < 70 ? 2000 : 1900;
    if (y < MIN_YEAR || y > MAX_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) bad();
    return toIso(y, m, d);
  };
  if (["aujourdhui", "aujourd'hui", "today", "maintenant", "now"].includes(w)) return today;
  if (["demain", "tomorrow"].includes(w)) return addDays(today, 1);
  if (["hier", "yesterday"].includes(w)) return addDays(today, -1);
  let m = /^([+-]\d{1,5})\s*([a-z]*)$/.exec(w);
  if (m) {
    const unit = UNITS[m[2]];
    if (!unit) return fail(`Unité inconnue dans « ${raw} » : jours, semaines, mois ou années.`);
    const out = shiftBy(today, Number(m[1]), unit);
    return parseIso(out) ? out : bad();
  }
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(w))) return make(Number(m[1]), Number(m[2]), Number(m[3]));
  if ((m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(w))) {
    const a = Number(m[1]), b = Number(m[3]), y = Number(m[4]);
    return loc.code === "en" && m[2] === "/" ? make(y, a, b) : make(y, b, a);
  }
  if ((m = /^(?:[a-z.]+\s+)?(\d{1,2})(?:er)?\s+([a-z.]+)\s+(\d{4})$/.exec(w))) { const mo = monthIndexByName(m[2]); if (mo) return make(Number(m[3]), mo, Number(m[1])); }
  if ((m = /^(?:[a-z.]+,?\s+)?([a-z.]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(w))) { const mo = monthIndexByName(m[1]); if (mo) return make(Number(m[3]), mo, Number(m[2])); }
  return fail(`Date non reconnue : « ${raw} ». Écrivez 25/12/2026, 2026-12-25, « 25 décembre 2026 », « aujourd'hui », « demain » ou « +7 » (jours).`);
}
const WEEKDAY_WORDS: Record<string, number> = {};
[FR, EN].forEach((l) => l.days.forEach((name, i) => { WEEKDAY_WORDS[norm(name)] = i; WEEKDAY_WORDS[norm(name).slice(0, 3)] = i; }));
/** « samedi, dimanche », « sam,dim », « 0,6 », « weekend » → [0, 6]. */
export function parseWeekdays(text: string): number[] {
  const out = new Set<number>();
  for (const part of String(text ?? "").split(/[\s,;]+/).map(norm).filter(Boolean)) {
    if (["aucun", "aucune", "none", "non"].includes(part)) continue;
    if (["weekend", "week-end", "we"].includes(part)) { out.add(0); out.add(6); continue; }
    if (/^[0-6]$/.test(part)) { out.add(Number(part)); continue; }
    const d = WEEKDAY_WORDS[part] ?? WEEKDAY_WORDS[part.replace(/\.$/, "")];
    if (d === undefined) return fail(`Jour de la semaine inconnu : « ${part} ». Écrivez lundi, mardi… ou des numéros 0 (dimanche) à 6 (samedi), ou weekend.`);
    out.add(d);
  }
  return [...out].sort((a, b) => a - b);
}
const COLORS: Record<string, string> = {
  vert: "#16a34a", green: "#16a34a", rouge: "#dc2626", red: "#dc2626", bleu: "#2563eb", blue: "#2563eb", orange: "#ea580c", violet: "#7c3aed", purple: "#7c3aed",
  gris: "#667085", gray: "#667085", grey: "#667085", jaune: "#ca8a04", yellow: "#ca8a04", rose: "#db2777", pink: "#db2777",
};
export function parseColor(text: string): string {
  const t = String(text ?? "").trim();
  if (!t) return "";
  if (/^#[0-9a-f]{6}$/i.test(t)) return t.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(t)) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`.toLowerCase();
  return COLORS[norm(t)] ?? fail(`Couleur inconnue : « ${t} ». Écrivez #2563eb ou vert, rouge, bleu, orange, violet, gris, jaune, rose.`);
}
const FLAG_TRUE = ["vrai", "oui", "true", "1", "on", "actif", "yes"], FLAG_FALSE = ["faux", "non", "false", "0", "off", "inactif", "no"];
const flag = (v: string, label: string): boolean => {
  const w = norm(v);
  if (FLAG_TRUE.includes(w)) return true;
  if (FLAG_FALSE.includes(w)) return false;
  return fail(`${label} : écrivez vrai ou faux.`);
};
const STYLE_WORDS: Record<string, DpStyle> = {
  popup: "popup", deroulant: "popup", champ: "popup", liste: "popup", dropdown: "popup",
  inline: "inline", calendrier: "inline", integre: "inline", grille: "inline",
  strip: "strip", bande: "strip", semaine: "strip", week: "strip",
  wheel: "wheel", molette: "wheel", molettes: "wheel", rouleau: "wheel",
  fields: "fields", listes: "fields", champs: "fields", selects: "fields", segments: "fields",
};
export const parseStyle = (v: string): DpStyle => STYLE_WORDS[norm(v)] ?? fail(`Style inconnu : « ${v} ». Styles : deroulant, calendrier, bande, molette, listes.`);
const parseDensity = (v: string): DpDensity => ({ compact: "compact", compacte: "compact", normal: "normal", normale: "normal", comfortable: "comfortable", confortable: "comfortable", aeree: "comfortable" } as Record<string, DpDensity>)[norm(v)] ?? fail("Densité attendue : compacte, normale ou aérée.");

// ───────────────────────────── le sélecteur ─────────────────────────────
export interface DpActResult { handled: boolean; changed: boolean; repaint: boolean }
const todayLocal = (): string => { const n = new Date(); return toIso(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const MAX_LIST = 4000;

export class DatePicker {
  options: DpOptions;
  /** Date choisie (mode simple) ou début de plage ; « » si aucune. */
  start = "";
  /** Fin de plage (mode plage) ; « » tant que la deuxième date n'est pas choisie. */
  end = "";
  viewY: number;
  viewM: number;
  viewMode: DpView = "days";
  open = false;
  focusIso = "";
  stripStart = "";
  notice = "";
  marks = new Map<string, DpMark>();
  disabledDates = new Set<string>();
  /** Parties saisies pour les styles « molette » et « listes » (0 = non choisie). */
  parts = { d: 0, m: 0, y: 0 };
  private clock: () => string;
  private formatAuto = true;
  private firstDayAuto = true;

  constructor(init: Partial<DpOptions> = {}, today?: () => string) {
    this.clock = today ?? todayLocal;
    const loc = localeOf(init.locale ?? "fr-FR");
    this.options = {
      style: "popup", mode: "single", locale: init.locale ?? "fr-FR", format: loc.defaultFormat, firstDay: loc.firstDay, weekNumbers: false, todayButton: true, clearButton: true,
      shortcuts: false, readOnly: false, placeholder: "", accent: "#2563eb", density: "normal", min: "", max: "", yearMin: 0, yearMax: 0, stripDays: 7, disabledWeekdays: [],
    };
    for (const [k, v] of Object.entries(init)) if (v !== undefined && k in this.options) (this.options as unknown as Record<string, unknown>)[k] = v;
    if (init.format !== undefined && init.format !== "") this.formatAuto = false;
    if (init.firstDay !== undefined) this.firstDayAuto = false;
    if (!(DP_STYLES as readonly string[]).includes(this.options.style)) this.options.style = "popup";
    const t = parseIso(this.today) ?? { y: 2026, m: 1, d: 1 };
    this.viewY = t.y; this.viewM = t.m;
    this.focusIso = this.today;
    this.ensureStrip(this.today);
  }

  get today(): string { return this.clock(); }
  get loc(): DpLocale { return localeOf(this.options.locale); }
  get isRange(): boolean { return this.options.mode === "range" && (this.options.style === "popup" || this.options.style === "inline" || this.options.style === "strip"); }
  /** Années proposées par les styles « molette » et « listes ». */
  yearRange(): { from: number; to: number } {
    const t = parseIso(this.today)!.y, o = this.options;
    let from = o.yearMin || t - 100, to = o.yearMax || t + 20;
    const mn = parseIso(o.min), mx = parseIso(o.max);
    if (mn) from = Math.max(from, mn.y);
    if (mx) to = Math.min(to, mx.y);
    return from > to ? { from: to, to: from } : { from, to };
  }

  // ── valeurs ──
  /** Lit une date (texte libre) et retourne l'ISO ; « » pour un texte vide. */
  normalize(text: string): string { return parseDateText(text, this.today, this.loc); }
  format(iso: string, format?: string): string { return formatDate(iso, format === undefined ? this.options.format : resolveFormat(format, this.loc), this.loc); }
  long(iso: string): string { return formatDate(iso, this.loc.ui.longFormat, this.loc); }
  /** Raison pour laquelle une date n'est pas choisissable, ou « » si elle l'est. */
  unavailableReason(iso: string): string {
    const o = this.options;
    if (o.min && iso < o.min) return `avant le ${this.format(o.min)}`;
    if (o.max && iso > o.max) return `après le ${this.format(o.max)}`;
    if (o.disabledWeekdays.includes(weekdayOf(iso))) return `un ${this.loc.days[weekdayOf(iso)]} n'est pas disponible`;
    if (this.disabledDates.has(iso)) return "jour désactivé";
    return "";
  }
  isDisabled(iso: string): boolean { return this.unavailableReason(iso) !== ""; }
  private requireAvailable(iso: string): void {
    const why = this.unavailableReason(iso);
    if (why) fail(`La date ${this.format(iso)} n'est pas disponible (${why}).`);
  }
  private touch(iso: string): void {
    const p = parseIso(iso); if (!p) return;
    this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.ensureStrip(iso); this.syncParts();
  }
  private syncParts(): void {
    const p = parseIso(this.start);
    if (p) this.parts = { d: p.d, m: p.m, y: p.y };
    else if (!this.start && this.parts.d && this.parts.m && this.parts.y) this.parts = { d: 0, m: 0, y: 0 };
  }
  private ensureStrip(iso: string): void {
    const n = this.options.stripDays, a = this.stripStart;
    if (!a || diffDays(a, iso) < 0 || diffDays(a, iso) >= n) this.stripStart = n === 7 ? startOfWeek(iso, this.options.firstDay) : addDays(iso, -Math.floor(n / 2));
  }
  /** Date seule (mode simple) ou début de plage. Un texte vide efface. */
  set(text: string): void {
    const raw = String(text ?? "").trim();
    if (!raw) { this.clear(); return; }
    if (this.isRange && /\s(?:\/|→|-)\s|;|\.\.\./.test(raw)) {
      const [a, b] = raw.split(/\s+(?:\/|→|-)\s+|\s*;\s*|\s*\.\.\.\s*/);
      this.setRange(a ?? "", b ?? "");
      return;
    }
    const iso = this.normalize(raw);
    this.requireAvailable(iso);
    this.start = iso; this.end = ""; this.notice = ""; this.touch(iso);
  }
  setRange(a: string, b: string): void {
    const s = this.normalize(a), e = this.normalize(b);
    if (!s) { this.clear(); return; }
    this.requireAvailable(s);
    if (e) {
      if (e < s) fail(`La date de fin (${this.format(e)}) précède la date de début (${this.format(s)}).`);
      this.requireAvailable(e);
    }
    this.start = s; this.end = e; this.notice = ""; this.touch(s);
  }
  clear(): void { this.start = ""; this.end = ""; this.notice = ""; this.parts = { d: 0, m: 0, y: 0 }; }
  get filled(): boolean { return this.start !== ""; }
  /** Valeur lue par le code : la date, ou « début / fin » en mode plage (« début » seul si la fin n'est pas choisie). */
  valueText(): string { return this.isRange && this.end ? `${this.start} / ${this.end}` : this.start; }
  /** Écrit une valeur dans le même format que valueText (utilisé par « définir » sur le composant). */
  setFromText(text: string): void { this.set(text); }
  state(): "vide" | "debut" | "date" | "plage" { return !this.start ? "vide" : this.isRange ? (this.end ? "plage" : "debut") : "date"; }
  /** Texte du champ (style déroulant) et des résumés. */
  display(): string {
    if (!this.start) return "";
    if (!this.isRange) return this.format(this.start);
    return this.end ? `${this.format(this.start)} – ${this.format(this.end)}` : `${this.format(this.start)} – …`;
  }
  summary(): string {
    const u = this.loc.ui;
    if (!this.start) return u.none;
    if (!this.isRange) return `${u.selection} : ${this.long(this.start)}`;
    return this.end ? `${u.from} ${this.long(this.start)} ${u.to} ${this.long(this.end)}` : `${u.from} ${this.long(this.start)} — ${u.pickEnd}`;
  }
  rangeLength(unit: string): number {
    if (!this.start) return 0;
    const e = this.end || (this.isRange ? "" : this.start);
    if (!e) return 0;
    const days = diffDays(this.start, e), u = norm(unit || "jours");
    if (["jours", "jour", "days", "day"].includes(u)) return days + 1;
    if (["nuits", "nuit", "nights", "night"].includes(u)) return days;
    if (["semaines", "semaine", "weeks", "week"].includes(u)) return Math.floor(days / 7);
    if (["mois", "months", "month"].includes(u)) return wholeMonths(this.start, e);
    return fail("Unité attendue : jours, nuits, semaines ou mois.");
  }
  /** Déplace la date (ou la plage entière) de n unités : jour, semaine, mois, annee. */
  shift(n: number, unit: string): void {
    if (!this.start) fail("Aucune date à déplacer : le sélecteur est vide.");
    const u = UNITS[norm(unit).replace(/s$/, "")] ?? UNITS[norm(unit)] ?? fail("Unité attendue : jour, semaine, mois ou annee.");
    const s = shiftBy(this.start, n, u), e = this.end ? shiftBy(this.end, n, u) : "";
    this.requireAvailable(s); if (e) this.requireAvailable(e);
    this.start = s; this.end = e; this.touch(s);
  }
  gotoMonth(iso: string): void { const p = parseIso(iso) ?? fail("Date attendue."); this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.viewMode = "days"; this.ensureStrip(iso); }

  // ── limites, jours désactivés, repères ──
  setLimits(min: string, max: string): void {
    const a = this.normalize(min), b = this.normalize(max);
    if (a && b && a > b) fail("La date minimale suit la date maximale.");
    this.options.min = a; this.options.max = b;
    this.revalidate();
  }
  /** Jours de la semaine désactivés (« samedi, dimanche », « weekend », « aucun »). */
  setDisabledWeekdays(text: string): void { this.options.disabledWeekdays = parseWeekdays(text); this.revalidate(); }
  /** Une date choisie qui n'est plus disponible après un changement de limites ou de jours désactivés est effacée (la valeur reste toujours valide). */
  private revalidate(): void {
    if (this.start && this.isDisabled(this.start)) this.clear();
    else if (this.end && this.isDisabled(this.end)) this.end = "";
  }
  setDisabledDates(text: string): void {
    const set = new Set<string>();
    for (const item of String(text ?? "").split(/[\n;,]+/).map((s) => s.trim()).filter(Boolean)) {
      const range = /^(.+?)\s*\.\.\s*(.+)$/.exec(item);
      if (range) {
        const a = this.normalize(range[1]), b = this.normalize(range[2]);
        if (b < a) fail(`Période inversée : « ${item} ».`);
        if (diffDays(a, b) > MAX_LIST) fail("Période trop longue (10 ans au plus).");
        for (let d = a; d <= b; d = addDays(d, 1)) set.add(d);
      } else set.add(this.normalize(item));
      if (set.size > MAX_LIST) fail("Trop de dates désactivées (4 000 au plus).");
    }
    this.disabledDates = set;
    this.revalidate();
  }
  setMarks(text: string): void {
    this.marks.clear();
    for (const line of String(text ?? "").split("\n").map((s) => s.trim()).filter(Boolean)) {
      const [d, label = "", color = ""] = line.split("|").map((s) => s.trim());
      this.addMark(d, label, color);
    }
  }
  addMark(dates: string, label = "", color = ""): void {
    const c = parseColor(color);
    for (const part of String(dates).split(/[;,]+/).map((s) => s.trim()).filter(Boolean)) {
      const iso = this.normalize(part);
      this.marks.set(iso, { label: label.slice(0, 80), color: c });
      if (this.marks.size > MAX_LIST) fail("Trop de repères (4 000 au plus).");
    }
  }

  // ── options nommées (commande dp-option) ──
  setOption(name: string, value: string): void {
    const o = this.options, v = String(value ?? "");
    switch (norm(name)) {
      case "format": o.format = resolveFormat(v, this.loc); this.formatAuto = !v.trim(); break;
      case "langue": case "locale": case "language": {
        const loc = localeOf(v); o.locale = v;
        if (this.formatAuto) o.format = loc.defaultFormat;
        if (this.firstDayAuto) { o.firstDay = loc.firstDay; this.stripStart = startOfWeek(this.start || this.today, o.firstDay); }
        break;
      }
      case "premier-jour": case "first-day": case "firstday": { const d = parseWeekdays(v); if (d.length !== 1) fail("Premier jour : un seul jour (lundi, dimanche, samedi…)."); o.firstDay = d[0]; this.firstDayAuto = false; this.stripStart = startOfWeek(this.start || this.today, o.firstDay); break; }
      case "semaines": case "numeros-semaine": case "week-numbers": o.weekNumbers = flag(v, "Numéros de semaine"); break;
      case "aujourdhui": case "bouton-aujourdhui": case "today-button": o.todayButton = flag(v, "Bouton Aujourd'hui"); break;
      case "effacer": case "bouton-effacer": case "clear-button": o.clearButton = flag(v, "Bouton Effacer"); break;
      case "raccourcis": case "shortcuts": o.shortcuts = flag(v, "Raccourcis"); break;
      case "lecture-seule": case "readonly": case "read-only": o.readOnly = flag(v, "Lecture seule"); if (o.readOnly) this.open = false; break;
      case "indice": case "placeholder": o.placeholder = v.slice(0, 80); break;
      case "accent": case "couleur": { const c = parseColor(v); if (!c) fail("Accent : écrivez une couleur (#2563eb ou bleu)."); o.accent = c; break; }
      case "densite": case "density": o.density = parseDensity(v); break;
      case "annee-min": case "year-min": { const n = Number(v); if (!Number.isInteger(n) || n < MIN_YEAR || n > MAX_YEAR) fail("Année minimale : un nombre entre 1000 et 9999."); o.yearMin = n; break; }
      case "annee-max": case "year-max": { const n = Number(v); if (!Number.isInteger(n) || n < MIN_YEAR || n > MAX_YEAR) fail("Année maximale : un nombre entre 1000 et 9999."); o.yearMax = n; break; }
      case "jours-bande": case "strip-days": { const n = Number(v); if (!Number.isInteger(n) || n < 3 || n > 14) fail("Jours de la bande : un nombre entre 3 et 14."); o.stripDays = n; this.stripStart = ""; this.ensureStrip(this.start || this.today); break; }
      default: return fail(`Option inconnue : « ${name} ». Options : format, langue, premier-jour, semaines, aujourdhui, effacer, raccourcis, lecture-seule, indice, accent, densite, annee-min, annee-max, jours-bande.`);
    }
  }
  setStyle(style: DpStyle): void {
    this.options.style = style; this.open = false; this.viewMode = "days";
    if (!this.isRange && this.end) this.end = "";
    this.ensureStrip(this.start || this.today); this.syncParts();
  }
  setMode(mode: DpMode): void {
    this.options.mode = mode;
    if (mode === "single") this.end = "";
    this.notice = "";
  }

  // ── sélection par l'utilisateur ──
  /** Choisit un jour. Retourne vrai quand la sélection est complète (plage : arrivée et départ choisis). */
  pick(iso: string): boolean {
    const why = this.unavailableReason(iso);
    if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }
    this.notice = "";
    let complete: boolean;
    if (this.isRange) {
      if (!this.start || this.end) { this.start = iso; this.end = ""; complete = false; }
      else if (iso < this.start) { this.start = iso; complete = false; }
      else { this.end = iso; complete = true; }
    } else { this.start = iso; this.end = ""; complete = true; }
    this.touch(iso);
    if (complete && this.options.style === "popup") this.open = false;
    return complete;
  }
  /** Date voulue par un raccourci (aujourd'hui, demain…) : { start, end }. */
  private shortcutRange(id: string): { s: string; e: string } {
    const t = this.today;
    switch (id) {
      case "today": return { s: t, e: t };
      case "tomorrow": return { s: addDays(t, 1), e: addDays(t, 1) };
      case "week": return { s: addDays(t, 7), e: addDays(t, 7) };
      case "last7": return { s: addDays(t, -6), e: t };
      case "last30": return { s: addDays(t, -29), e: t };
      case "thismonth": { const p = parseIso(t)!; return { s: toIso(p.y, p.m, 1), e: toIso(p.y, p.m, daysInMonth(p.y, p.m)) }; }
      default: return fail(`Raccourci inconnu : « ${id} ».`);
    }
  }
  shortcut(id: string): boolean {
    const { s, e } = this.shortcutRange(id);
    if (this.isRange) {
      for (const d of [s, e]) { const why = this.unavailableReason(d); if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; } }
      this.start = s; this.end = e; this.notice = ""; this.touch(s);
      if (this.options.style === "popup") this.open = false;
      return true;
    }
    return this.pick(s);
  }
  navigate(delta: number): void {
    if (this.viewMode === "years") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + 12 * delta)); return; }
    if (this.viewMode === "months") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + delta)); return; }
    const total = this.viewY * 12 + (this.viewM - 1) + delta;
    this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, Math.floor(total / 12))); this.viewM = total - Math.floor(total / 12) * 12 + 1;
    if (this.viewY === MAX_YEAR && this.viewM > 12) this.viewM = 12;
  }
  stripShift(delta: number): void { this.stripStart = addDays(this.stripStart, delta * this.options.stripDays); }
  /** Navigation au clavier dans une grille de jours : flèches, Début/Fin, PageHaut/PageBas (Maj : année). Retourne vrai si la touche est gérée. */
  keyNav(key: string, shift = false): boolean {
    const base = this.focusIso || this.start || this.today;
    let next: string;
    switch (key) {
      case "ArrowLeft": next = addDays(base, -1); break;
      case "ArrowRight": next = addDays(base, 1); break;
      case "ArrowUp": next = addDays(base, -7); break;
      case "ArrowDown": next = addDays(base, 7); break;
      case "PageUp": next = addMonths(base, shift ? -12 : -1); break;
      case "PageDown": next = addMonths(base, shift ? 12 : 1); break;
      case "Home": next = startOfWeek(base, this.options.firstDay); break;
      case "End": next = addDays(startOfWeek(base, this.options.firstDay), 6); break;
      default: return false;
    }
    if (!parseIso(next)) return true;
    const p = parseIso(next)!;
    this.focusIso = next; this.viewY = p.y; this.viewM = p.m; this.viewMode = "days"; this.ensureStrip(next);
    return true;
  }

  // ── styles « molette » et « listes » ──
  /** Nombre de jours du mois courant des parties (31 si le mois n'est pas encore choisi). */
  partDays(): number { return this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : this.parts.m ? daysInMonth(2024, this.parts.m) : 31; }
  /** Vrai si choisir « n » pour cette partie donnerait une date indisponible. */
  partDisabled(part: DpPart, n: number): boolean {
    const p = { ...this.parts };
    if (part === "day") p.d = n; else if (part === "month") p.m = n; else p.y = n;
    if (!(p.d && p.m && p.y)) return false;
    return this.isDisabled(toIso(p.y, p.m, Math.min(p.d, daysInMonth(p.y, p.m))));
  }
  /** Change une partie. `fill` (molette) complète les autres parties avec aujourd'hui ; sans lui (listes), la date reste vide tant que les trois parties ne sont pas choisies. */
  setPart(part: DpPart, n: number, fill = false): boolean {
    const before = this.start;
    const next = { ...this.parts };
    if (fill && !(next.d && next.m && next.y)) { const b = parseIso(this.start || this.today)!; if (!next.d) next.d = b.d; if (!next.m) next.m = b.m; if (!next.y) next.y = b.y; }
    if (part === "day") next.d = n; else if (part === "month") next.m = n; else next.y = n;
    if (next.d && next.m && next.y) {
      const d = Math.min(next.d, daysInMonth(next.y, next.m)), iso = toIso(next.y, next.m, d);
      const why = this.unavailableReason(iso);
      if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }
      this.notice = ""; this.start = iso; this.end = ""; this.parts = { d, m: next.m, y: next.y }; this.touch(iso);
    } else { this.parts = next; this.start = ""; this.end = ""; this.notice = ""; }
    return this.start !== before;
  }
  wheelStep(part: DpPart, delta: number): boolean {
    const base = parseIso(this.start || this.today)!, yr = this.yearRange();
    const cur = this.parts[part === "day" ? "d" : part === "month" ? "m" : "y"] || (part === "day" ? base.d : part === "month" ? base.m : base.y);
    const lim = part === "day" ? [1, this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : daysInMonth(base.y, base.m)] : part === "month" ? [1, 12] : [yr.from, yr.to];
    return this.setPart(part, Math.min(lim[1], Math.max(lim[0], cur + delta)), true);
  }

  // ── événements de l'interface ──
  private signature(): string { return JSON.stringify([this.start, this.end, this.viewY, this.viewM, this.viewMode, this.open, this.focusIso, this.stripStart, this.notice, this.parts]); }
  /** Point d'entrée unique des interactions (attributs data-dp-act / data-dp-val du HTML rendu). */
  act(action: string, val = ""): DpActResult {
    const before = this.signature(), valueBefore = `${this.start}|${this.end}`;
    const o = this.options;
    const viewOnly = ["prev", "next", "title", "month", "year", "strip-prev", "strip-next"];
    if (o.readOnly && !viewOnly.includes(action)) return { handled: false, changed: false, repaint: false };
    let changed = false;
    try {
      switch (action) {
        case "toggle": this.open = !this.open; if (this.open) { this.viewMode = "days"; this.touch(this.start || this.today); } break;
        case "open": if (!this.open) { this.open = true; this.viewMode = "days"; this.touch(this.start || this.today); } break;
        case "close": this.open = false; this.viewMode = "days"; break;
        case "day": { if (!parseIso(val)) break; changed = this.pick(val); break; }
        case "prev": this.navigate(-1); break;
        case "next": this.navigate(1); break;
        case "strip-prev": this.stripShift(-1); break;
        case "strip-next": this.stripShift(1); break;
        case "title": this.viewMode = this.viewMode === "days" ? "months" : this.viewMode === "months" ? "years" : "days"; break;
        case "month": { const n = Number(val); if (n >= 1 && n <= 12) { this.viewM = n; this.viewMode = "days"; } break; }
        case "year": { const n = Number(val); if (n >= MIN_YEAR && n <= MAX_YEAR) { this.viewY = n; this.viewMode = "months"; } break; }
        case "today": changed = this.pick(this.today); break;
        case "clear": changed = this.start !== ""; this.clear(); if (o.style === "popup") this.open = false; break;
        case "shortcut": changed = this.shortcut(val); break;
        case "wheel": { const [part, d] = val.split(":"); if (part === "day" || part === "month" || part === "year") changed = this.wheelStep(part, Number(d) || 0); break; }
        case "part": {
          const [part, n] = val.split(":");
          if (part === "day" || part === "month" || part === "year") changed = this.setPart(part, Number(n) || 0, o.style === "wheel");
          break;
        }
        case "input": {
          const text = String(val ?? "").trim();
          if (!text) { changed = this.start !== ""; this.clear(); break; }
          const prev = this.valueText();
          try { this.set(text); changed = this.valueText() !== prev; } catch (error) { if (error instanceof DatePickerError) this.notice = error.message; else throw error; }
          break;
        }
        default: return { handled: false, changed: false, repaint: false };
      }
    } catch (error) { if (error instanceof DatePickerError) this.notice = error.message; else throw error; }
    // « changed » : la sélection (début ou fin) a changé. En mode plage l'événement a donc lieu au choix de l'arrivée puis au choix du départ ; dp-etat donne debut ou plage.
    changed = `${this.start}|${this.end}` !== valueBefore;
    return { handled: true, changed, repaint: this.signature() !== before };
  }
}

// ───────────────────────────── construction depuis les propriétés d'un composant ─────────────────────────────
export interface DpProps {
  dpStyle?: string; dpMode?: string; dpValue?: string; dpEnd?: string; dpMin?: string; dpMax?: string; dpFormat?: string; dpLocale?: string; dpFirstDay?: number;
  dpWeekNumbers?: boolean; dpTodayButton?: boolean; dpClearButton?: boolean; dpShortcuts?: boolean; dpReadOnly?: boolean; dpPlaceholder?: string; dpAccent?: string;
  dpDensity?: string; dpDisabledDays?: string; dpDisabledDates?: string; dpMarks?: string; dpYearMin?: number; dpYearMax?: number; dpStripDays?: number;
}
/** Construit un sélecteur depuis les propriétés du composant (Studio) ou de sa configuration (site web). Une configuration invalide est signalée par `notice`. */
export function datePickerFromProps(w: DpProps, today?: () => string): DatePicker {
  const style: DpStyle = (DP_STYLES as readonly string[]).includes(w.dpStyle ?? "") ? (w.dpStyle as DpStyle) : "popup";
  let locale = w.dpLocale?.trim() ?? "", localeError = "";
  if (locale) { try { localeOf(locale); } catch (error) { if (!(error instanceof DatePickerError)) throw error; localeError = error.message; locale = ""; } }
  const p = new DatePicker({
    style, mode: w.dpMode === "range" ? "range" : "single",
    ...(locale ? { locale } : {}),
    weekNumbers: w.dpWeekNumbers === true, todayButton: w.dpTodayButton !== false, clearButton: w.dpClearButton !== false, shortcuts: w.dpShortcuts === true, readOnly: w.dpReadOnly === true,
    placeholder: (w.dpPlaceholder ?? "").slice(0, 80),
    ...(w.dpFirstDay !== undefined && Number.isInteger(w.dpFirstDay) && w.dpFirstDay >= 0 && w.dpFirstDay <= 6 ? { firstDay: w.dpFirstDay } : {}),
    ...(w.dpYearMin ? { yearMin: w.dpYearMin } : {}), ...(w.dpYearMax ? { yearMax: w.dpYearMax } : {}),
    ...(w.dpStripDays && w.dpStripDays >= 3 && w.dpStripDays <= 14 ? { stripDays: Math.round(w.dpStripDays) } : {}),
  }, today);
  if (localeError) p.notice = localeError;
  try {
    if (w.dpFormat?.trim()) p.setOption("format", w.dpFormat);
    if (w.dpAccent && /^#[0-9a-f]{6}$/i.test(w.dpAccent)) p.options.accent = w.dpAccent.toLowerCase();
    if (w.dpDensity) p.setOption("densite", w.dpDensity);
    if (w.dpMin?.trim() || w.dpMax?.trim()) p.setLimits(w.dpMin ?? "", w.dpMax ?? "");
    if (w.dpDisabledDays?.trim()) p.options.disabledWeekdays = parseWeekdays(w.dpDisabledDays);
    if (w.dpDisabledDates?.trim()) p.setDisabledDates(w.dpDisabledDates);
    if (w.dpMarks?.trim()) p.setMarks(w.dpMarks);
    if (w.dpValue?.trim()) { if (w.dpMode === "range" && w.dpEnd?.trim()) p.setRange(w.dpValue, w.dpEnd); else p.set(w.dpValue); }
  } catch (error) { if (error instanceof DatePickerError) p.notice = error.message; else throw error; }
  return p;
}

// ───────────────────────────── opérations des commandes « dp-* » ─────────────────────────────
/**
 * Exécute une opération de commande et retourne la valeur lue (le cas échéant). `args` : arguments déjà résolus, sans le composant ni le résultat.
 * Les opérations qui lisent ne modifient jamais le sélecteur ; une erreur de données lève DatePickerError sans modification partielle.
 */
export function runDatePickerOp(p: DatePicker, op: string, args: string[]): string | void {
  const need = (n: number): void => { if (args.length < n) fail(`Il manque ${n - args.length} argument${n - args.length > 1 ? "s" : ""} pour cette commande.`); };
  const fmt = (iso: string, f?: string): string => {
    if (!iso) return "";
    const spec = f === undefined || f === "" ? "yyyy-MM-dd" : f;
    return norm(spec) === "affiche" || norm(spec) === "display" ? p.format(iso) : formatDate(iso, resolveFormat(spec, p.loc), p.loc);
  };
  switch (op) {
    case "style": need(1); p.setStyle(parseStyle(args[0])); return;
    case "mode": {
      need(1); const m = norm(args[0]);
      if (["simple", "single", "date", "un"].includes(m)) p.setMode("single");
      else if (["plage", "range", "periode", "intervalle"].includes(m)) { if (p.options.style === "wheel" || p.options.style === "fields") fail("Le mode plage n'existe pas pour les styles molette et listes : utilisez deroulant, calendrier ou bande."); p.setMode("range"); }
      else fail("Mode attendu : simple ou plage.");
      return;
    }
    case "option": need(2); p.setOption(args[0], args[1]); return;
    case "limits": need(2); p.setLimits(args[0], args[1]); return;
    case "weekdays-off": p.setDisabledWeekdays(args[0] ?? ""); return;
    case "dates-off": p.setDisabledDates(args[0] ?? ""); return;
    case "mark": need(1); p.addMark(args[0], args[1] ?? "", args[2] ?? ""); return;
    case "marks-clear": p.marks.clear(); return;
    case "set": need(1); p.set(args[0]); return;
    case "clear": p.clear(); return;
    case "get": {
      if (!p.start) return "";
      const f = args[0];
      return (p.isRange && p.end ? `${fmt(p.start, f)} / ${fmt(p.end, f)}` : fmt(p.start, f));
    }
    case "range-set": need(2); if (!p.isRange) fail("Le sélecteur n'est pas en mode plage : écrivez d'abord dp-mode \"Nom\" plage (styles déroulant, calendrier ou bande)."); p.setRange(args[0], args[1]); return;
    case "start": return fmt(p.start, args[0]);
    case "end": return fmt(p.end || (p.isRange ? "" : p.start), args[0]);
    case "duration": return String(p.rangeLength(args[0] ?? "jours"));
    case "today": { const t = p.today; p.set(t); return; }
    case "shift": { need(1); const n = Number(String(args[0]).replace(",", ".")); if (!Number.isInteger(n)) fail("Le nombre d'unités doit être un entier."); p.shift(n, args[1] ?? "jour"); return; }
    case "goto": need(1); p.gotoMonth(p.normalize(args[0])); return;
    case "open": if (p.options.style === "popup" && !p.options.readOnly) { p.open = true; p.viewMode = "days"; } return;
    case "close": p.open = false; return;
    case "filled": return p.filled ? "oui" : "non";
    case "weekday": {
      if (!p.start) return "";
      const wd = weekdayOf(p.start), kind = norm(args[0] ?? "long");
      if (kind === "numero" || kind === "number") return String(wd);
      if (kind === "iso") return String(wd === 0 ? 7 : wd);
      return kind === "court" || kind === "short" ? p.loc.daysShort[wd] : p.loc.days[wd];
    }
    case "state": return p.state();
    case "week": return p.start ? String(isoWeekOf(p.start)) : "";
    default: return fail(`Opération de sélecteur de date inconnue : ${op}.`);
  }
}

// ───────────────────────────── rendu HTML ─────────────────────────────
export interface DpRenderOptions {
  /** Identifiant du composant (attribut data-dp). */
  id: string;
  /** Libellé affiché au-dessus du champ. */
  title?: string;
  /** Nom accessible. */
  label?: string;
}
const ICON_CAL = `<svg class="dp2-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 2.5v3M17 2.5v3M3.5 9.5h17M5 4.5h14A1.5 1.5 0 0 1 20.5 6v13a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const navBtn = (act: string, glyph: string, label: string, disabled = false): string =>
  `<button type="button" class="dp2-nav" data-dp-act="${act}" aria-label="${esc(label)}" title="${esc(label)}"${disabled ? " disabled" : ""}>${glyph}</button>`;

function monthOutOfLimits(p: DatePicker, y: number, m: number): boolean {
  const first = toIso(y, m, 1), last = toIso(y, m, daysInMonth(y, m));
  return Boolean((p.options.max && first > p.options.max) || (p.options.min && last < p.options.min));
}
function dayCell(p: DatePicker, iso: string, tab: string, view: { y: number; m: number } | null): string {
  const pi = parseIso(iso)!, today = p.today === iso;
  const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : iso === p.start;
  const inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;
  const off = p.isDisabled(iso), mark = p.marks.get(iso);
  const cls = ["dp2-day", (isStart || isEnd) && "is-selected", p.isRange && isStart && "is-start", p.isRange && isEnd && p.end && "is-end", inRange && "is-inrange", today && "is-today", off && "is-disabled",
    view && (pi.y !== view.y || pi.m !== view.m) && "is-out", mark && "has-mark"].filter(Boolean).join(" ");
  const label = `${p.long(iso)}${mark?.label ? `, ${mark.label}` : ""}`;
  return `<button type="button" class="${cls}" role="gridcell" data-dp-act="day" data-dp-val="${iso}" data-dp-day="${iso}" tabindex="${iso === tab ? 0 : -1}" aria-label="${esc(label)}" aria-selected="${isStart || isEnd || Boolean(inRange)}"${off ? ` aria-disabled="true"` : ""}${today ? ` aria-current="date"` : ""}${mark?.label ? ` title="${esc(mark.label)}"` : ""}><span class="dp2-num">${pi.d}</span>${mark ? `<i class="dp2-dot"${mark.color ? ` style="background:${mark.color}"` : ""} aria-hidden="true"></i>` : ""}</button>`;
}
function daysGrid(p: DatePicker): string {
  const o = p.options, L = p.loc, first = toIso(p.viewY, p.viewM, 1), start = startOfWeek(first, o.firstDay);
  const inGrid = (iso: string): boolean => diffDays(start, iso) >= 0 && diffDays(start, iso) < 42;
  const tab = inGrid(p.focusIso) && parseIso(p.focusIso)!.m === p.viewM ? p.focusIso : first;
  let head = o.weekNumbers ? `<span class="dp2-dow dp2-wkh" role="columnheader" aria-label="${esc(L.ui.week)}">${esc(L.ui.week)}</span>` : "";
  for (let i = 0; i < 7; i++) { const d = (o.firstDay + i) % 7; head += `<span class="dp2-dow" role="columnheader" aria-label="${esc(L.days[d])}">${esc(L.daysMin[d])}</span>`; }
  let rows = "";
  for (let r = 0; r < 6; r++) {
    const rowStart = addDays(start, r * 7);
    let cells = o.weekNumbers ? `<span class="dp2-wk" role="rowheader">${isoWeekOf(addDays(rowStart, (4 - o.firstDay + 7) % 7))}</span>` : "";
    for (let i = 0; i < 7; i++) cells += dayCell(p, addDays(rowStart, i), tab, { y: p.viewY, m: p.viewM });
    rows += `<div class="dp2-row" role="row">${cells}</div>`;
  }
  return `<div class="dp2-grid${o.weekNumbers ? " dp2-grid--wk" : ""}" role="grid" aria-label="${esc(cap(L.months[p.viewM - 1]))} ${p.viewY}"><div class="dp2-row dp2-dows" role="row">${head}</div>${rows}</div>`;
}
function monthsGrid(p: DatePicker): string {
  const L = p.loc, sel = parseIso(p.start), cur = parseIso(p.today)!;
  return `<div class="dp2-pick" role="group" aria-label="${esc(L.ui.month)}">${L.monthsShort.map((name, i) => {
    const m = i + 1, off = monthOutOfLimits(p, p.viewY, m);
    return `<button type="button" class="dp2-cell${sel && sel.y === p.viewY && sel.m === m ? " is-selected" : ""}${cur.y === p.viewY && cur.m === m ? " is-today" : ""}${off ? " is-disabled" : ""}" data-dp-act="month" data-dp-val="${m}" aria-label="${esc(cap(L.months[i]))} ${p.viewY}"${off ? ` aria-disabled="true"` : ""}>${esc(cap(name.replace(/\.$/, "")))}</button>`;
  }).join("")}</div>`;
}
function yearsGrid(p: DatePicker): string {
  const L = p.loc, first = Math.floor(p.viewY / 12) * 12, sel = parseIso(p.start), cur = parseIso(p.today)!;
  let cells = "";
  for (let y = first; y < first + 12; y++) {
    const off = (p.options.min && y < parseIso(p.options.min)!.y) || (p.options.max && y > parseIso(p.options.max)!.y);
    cells += `<button type="button" class="dp2-cell${sel && sel.y === y ? " is-selected" : ""}${cur.y === y ? " is-today" : ""}${off ? " is-disabled" : ""}" data-dp-act="year" data-dp-val="${y}"${off ? ` aria-disabled="true"` : ""}>${y}</button>`;
  }
  return `<div class="dp2-pick" role="group" aria-label="${esc(L.ui.year)}">${cells}</div>`;
}
function footer(p: DatePicker): string {
  const o = p.options, u = p.loc.ui;
  const chips: string[] = [];
  if (o.shortcuts) {
    const list: [string, string][] = p.isRange ? [["last7", u.last7], ["last30", u.last30], ["thismonth", u.thisMonth]] : [["tomorrow", u.tomorrow], ["week", u.inWeek]];
    for (const [id, label] of list) chips.push(`<button type="button" class="dp2-chip" data-dp-act="shortcut" data-dp-val="${id}">${esc(label)}</button>`);
  }
  if (o.todayButton && !p.isRange) chips.unshift(`<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>`);
  if (o.clearButton && p.start) chips.push(`<button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button>`);
  return chips.length ? `<div class="dp2-foot">${chips.join("")}</div>` : "";
}
function calendarHtml(p: DatePicker): string {
  const L = p.loc, u = L.ui;
  const title = p.viewMode === "days" ? `${cap(L.months[p.viewM - 1])} ${p.viewY}` : p.viewMode === "months" ? String(p.viewY) : `${Math.floor(p.viewY / 12) * 12} – ${Math.floor(p.viewY / 12) * 12 + 11}`;
  const prev = p.viewMode === "days" ? u.prevMonth : p.viewMode === "months" ? u.prevYear : u.prevYears;
  const next = p.viewMode === "days" ? u.nextMonth : p.viewMode === "months" ? u.nextYear : u.nextYears;
  const body = p.viewMode === "days" ? daysGrid(p) : p.viewMode === "months" ? monthsGrid(p) : yearsGrid(p);
  return `<div class="dp2-cal"><div class="dp2-head">${navBtn("prev", "‹", prev)}<button type="button" class="dp2-title" data-dp-act="title" aria-live="polite" aria-label="${esc(`${title} — ${u.chooseView}`)}">${esc(title)}<span class="dp2-caret" aria-hidden="true">▾</span></button>${navBtn("next", "›", next)}</div>${body}${footer(p)}</div>`;
}
const noticeHtml = (p: DatePicker): string => p.notice ? `<div class="dp2-notice" role="alert">${esc(p.notice)}</div>` : "";
const summaryHtml = (p: DatePicker): string => `<p class="dp2-summary" aria-live="polite">${esc(p.summary())}</p>`;

function popupHtml(p: DatePicker, r: DpRenderOptions): string {
  const u = p.loc.ui, o = p.options, ph = o.placeholder || (p.isRange ? u.placeholderRange : u.placeholder);
  const name = esc(r.label || r.title || u.placeholder);
  const field = `<div class="dp2-field"><input class="dp2-input" type="text" data-dp-input data-dp-act="open" value="${esc(p.display())}" placeholder="${esc(ph)}" aria-label="${name}" aria-haspopup="dialog" aria-expanded="${p.open}" autocomplete="off" spellcheck="false"${o.readOnly ? " readonly" : ""}>`
    + `<button type="button" class="dp2-iconbtn" data-dp-act="toggle" aria-label="${esc(u.open)}" aria-expanded="${p.open}" title="${esc(u.open)}"${o.readOnly ? " disabled" : ""}>${ICON_CAL}</button></div>`;
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}${field}${noticeHtml(p)}${p.open ? `<div class="dp2-pop" role="dialog" aria-label="${esc(u.calendar)}">${calendarHtml(p)}</div>` : ""}`;
}
function inlineHtml(p: DatePicker, r: DpRenderOptions): string {
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}${calendarHtml(p)}${noticeHtml(p)}${summaryHtml(p)}`;
}
function stripHtml(p: DatePicker, r: DpRenderOptions): string {
  const L = p.loc, u = L.ui, o = p.options, a = p.stripStart, b = addDays(a, o.stripDays - 1);
  const pa = parseIso(a)!, pb = parseIso(b)!;
  const title = pa.y === pb.y && pa.m === pb.m ? `${cap(L.months[pa.m - 1])} ${pa.y}` : pa.y === pb.y ? `${cap(L.months[pa.m - 1])} – ${L.months[pb.m - 1]} ${pa.y}` : `${cap(L.monthsShort[pa.m - 1])} ${pa.y} – ${L.monthsShort[pb.m - 1]} ${pb.y}`;
  const tab = diffDays(a, p.focusIso) >= 0 && diffDays(a, p.focusIso) < o.stripDays ? p.focusIso : (p.start && diffDays(a, p.start) >= 0 && diffDays(a, p.start) < o.stripDays ? p.start : a);
  let days = "";
  for (let i = 0; i < o.stripDays; i++) {
    const iso = addDays(a, i), pi = parseIso(iso)!, wd = weekdayOf(iso), off = p.isDisabled(iso), mark = p.marks.get(iso);
    const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : isStart, inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;
    const cls = ["dp2-sday", (isStart || isEnd) && "is-selected", inRange && "is-inrange", p.today === iso && "is-today", off && "is-disabled", mark && "has-mark"].filter(Boolean).join(" ");
    days += `<button type="button" class="${cls}" data-dp-act="day" data-dp-val="${iso}" data-dp-day="${iso}" tabindex="${iso === tab ? 0 : -1}" aria-label="${esc(`${p.long(iso)}${mark?.label ? `, ${mark.label}` : ""}`)}" aria-pressed="${isStart || isEnd || Boolean(inRange)}"${off ? ` aria-disabled="true"` : ""}${p.today === iso ? ` aria-current="date"` : ""}><span class="dp2-sdow">${esc(L.daysShort[wd].replace(/\.$/, ""))}</span><span class="dp2-snum">${pi.d}</span>${mark ? `<i class="dp2-dot"${mark.color ? ` style="background:${mark.color}"` : ""} aria-hidden="true"></i>` : `<i class="dp2-dot dp2-dot--none" aria-hidden="true"></i>`}</button>`;
  }
  const todayBtn = o.todayButton ? `<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>` : "";
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-shead">${navBtn("strip-prev", "‹", u.prevWeek)}<span class="dp2-stitle" aria-live="polite">${esc(title)}</span>${navBtn("strip-next", "›", u.nextWeek)}${todayBtn}</div><div class="dp2-sdays" role="group" aria-label="${esc(title)}">${days}</div>${noticeHtml(p)}${summaryHtml(p)}`;
}
function wheelColumn(p: DatePicker, part: DpPart): string {
  const L = p.loc, base = parseIso(p.start || p.today)!;
  const key = part === "day" ? "d" : part === "month" ? "m" : "y";
  const pending = !p.start;
  const yr = p.yearRange();
  const lo = part === "year" ? yr.from : 1, hi = part === "day" ? (p.parts.m && p.parts.y ? daysInMonth(p.parts.y, p.parts.m) : daysInMonth(base.y, base.m)) : part === "month" ? 12 : yr.to;
  const cur = Math.min(hi, Math.max(lo, p.parts[key] || base[key]));
  const text = (n: number): string => part === "month" ? cap(L.monthsShort[n - 1].replace(/\.$/, "")) : part === "day" ? pad(n) : String(n);
  let items = "";
  for (let off = -2; off <= 2; off++) {
    const n = cur + off;
    if (n < lo || n > hi) { items += `<span class="dp2-witem dp2-witem--pad" aria-hidden="true"></span>`; continue; }
    const disabled = p.partDisabled(part, n);
    items += `<button type="button" class="dp2-witem${off === 0 ? " is-center" : ""}${disabled ? " is-disabled" : ""}" tabindex="-1" data-dp-act="part" data-dp-val="${part}:${n}" data-dist="${Math.abs(off)}"${off === 0 ? ` aria-current="true"` : ""}${disabled ? ` aria-disabled="true"` : ""}>${esc(text(n))}</button>`;
  }
  const name = part === "day" ? L.ui.day : part === "month" ? L.ui.month : L.ui.year;
  return `<div class="dp2-wcol${pending ? " is-pending" : ""}" role="spinbutton" tabindex="0" data-dp-wheel="${part}" aria-label="${esc(name)}" aria-valuenow="${cur}" aria-valuemin="${lo}" aria-valuemax="${hi}" aria-valuetext="${esc(text(cur))}" title="${esc(L.ui.wheelHint)}">${items}</div>`;
}
function wheelHtml(p: DatePicker, r: DpRenderOptions): string {
  const u = p.loc.ui, o = p.options;
  const todayBtn = o.todayButton ? `<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>` : "";
  const clearBtn = o.clearButton && p.start ? `<button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button>` : "";
  const order: DpPart[] = p.loc.code === "en" ? ["month", "day", "year"] : ["day", "month", "year"];
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-wheel" role="group" aria-label="${esc(r.label || r.title || u.placeholder)}"><div class="dp2-wband" aria-hidden="true"></div>${order.map((part) => wheelColumn(p, part)).join("")}</div>${todayBtn || clearBtn ? `<div class="dp2-foot">${todayBtn}${clearBtn}</div>` : ""}${noticeHtml(p)}${summaryHtml(p)}`;
}
function fieldsHtml(p: DatePicker, r: DpRenderOptions): string {
  const L = p.loc, u = L.ui, yr = p.yearRange(), o = p.options;
  const sel = (part: DpPart, name: string, values: number[], text: (n: number) => string): string => {
    const key = part === "day" ? "d" : part === "month" ? "m" : "y", cur = p.parts[key];
    return `<label class="dp2-sel"><span class="dp2-sel-name">${esc(name)}</span><select class="dp2-select" data-dp-part="${part}" aria-label="${esc(name)}"><option value=""${cur ? "" : " selected"}>${esc(name)}</option>${values.map((n) => `<option value="${n}"${cur === n ? " selected" : ""}${p.partDisabled(part, n) ? " disabled" : ""}>${esc(text(n))}</option>`).join("")}</select></label>`;
  };
  const days = Array.from({ length: p.partDays() }, (_, i) => i + 1), months = Array.from({ length: 12 }, (_, i) => i + 1), years = Array.from({ length: yr.to - yr.from + 1 }, (_, i) => yr.from + i);
  const parts = { day: sel("day", u.day, days, (n) => String(n)), month: sel("month", u.month, months, (n) => cap(L.months[n - 1])), year: sel("year", u.year, years, (n) => String(n)) };
  const order: DpPart[] = L.code === "en" ? ["month", "day", "year"] : ["day", "month", "year"];
  const clearBtn = o.clearButton && (p.start || p.parts.d || p.parts.m || p.parts.y) ? `<div class="dp2-foot"><button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button></div>` : "";
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-fields" role="group" aria-label="${esc(r.label || r.title || u.placeholder)}">${order.map((k) => parts[k]).join("")}</div>${clearBtn}${noticeHtml(p)}${p.start ? summaryHtml(p) : ""}`;
}
/** HTML complet du composant. Les attributs data-dp-act, data-dp-val, data-dp-input, data-dp-part et data-dp-wheel sont lus par dpDispatch. */
export function renderDatePicker(p: DatePicker, r: DpRenderOptions): string {
  const o = p.options;
  const inner = o.style === "popup" ? popupHtml(p, r) : o.style === "inline" ? inlineHtml(p, r) : o.style === "strip" ? stripHtml(p, r) : o.style === "wheel" ? wheelHtml(p, r) : fieldsHtml(p, r);
  const accent = /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : "#2563eb";
  return `<div class="dp2 dp2--${o.style} dp2--${o.density}${p.open ? " is-open" : ""}${o.readOnly ? " is-readonly" : ""}${p.isRange ? " is-range" : ""}" data-dp="${esc(r.id)}" style="--dp-accent:${accent}">${inner}</div>`;
}

// ───────────────────────────── événements partagés (Studio et site web) ─────────────────────────────
export interface DpElementLike { closest(selector: string): DpElementLike | null; getAttribute(name: string): string | null; value?: string }
export interface DpDispatchResult { handled: boolean; changed: boolean; repaint: boolean; /** Sélecteur CSS (dans le composant) de l'élément qui doit recevoir le focus après le redessin. */ focus: string | null; preventDefault: boolean }
const NONE: DpDispatchResult = { handled: false, changed: false, repaint: false, focus: null, preventDefault: false };
const cssAttr = (v: string): string => v.replace(/["\\]/g, "\\$&");
function focusAfter(p: DatePicker, action: string, val: string): string | null {
  switch (action) {
    case "day": case "today": case "shortcut": return p.options.style === "popup" && !p.open ? "[data-dp-input]" : `[data-dp-day="${cssAttr(p.focusIso)}"]`;
    case "toggle": return p.open ? `[data-dp-day="${cssAttr(p.focusIso)}"]` : "[data-dp-act=\"toggle\"]";
    case "open": case "close": case "clear": return p.options.style === "popup" ? "[data-dp-input]" : null;
    case "prev": case "next": case "title": return `[data-dp-act="${action}"]`;
    case "month": case "year": return ".dp2-title";
    case "strip-prev": case "strip-next": return `[data-dp-act="${action}"]`;
    case "part": return `[data-dp-part="${cssAttr(val.split(":")[0])}"], [data-dp-wheel="${cssAttr(val.split(":")[0])}"]`;
    case "wheel": return `[data-dp-wheel="${cssAttr(val.split(":")[0])}"]`;
    default: return null;
  }
}
/**
 * Traduit un événement du navigateur en opération sur le sélecteur. `kind` : click, change, keydown, wheel. `target` : l'élément visé.
 * Le résultat dit s'il faut redessiner, quel élément refocaliser et si l'événement « changement » du composant doit être déclenché.
 */
export function dpDispatch(p: DatePicker, kind: "click" | "change" | "keydown" | "wheel", target: DpElementLike, ev: { key?: string; shiftKey?: boolean; deltaY?: number } = {}): DpDispatchResult {
  const done = (a: DpActResult, focus: string | null, prevent = true): DpDispatchResult => ({ handled: a.handled, changed: a.changed, repaint: a.repaint, focus, preventDefault: prevent && a.handled });
  if (kind === "click") {
    const el = target.closest("[data-dp-act]"); if (!el) return NONE;
    const action = el.getAttribute("data-dp-act") || "", val = el.getAttribute("data-dp-val") || "";
    if (action === "open" && p.open) return NONE;
    const a = p.act(action, val);
    return done(a, focusAfter(p, action, val), action !== "open");
  }
  if (kind === "change") {
    const input = target.closest("[data-dp-input]");
    if (input) { const a = p.act("input", input.value ?? ""); return done(a, null, false); }
    const part = target.closest("[data-dp-part]");
    if (part) { const k = part.getAttribute("data-dp-part") || ""; const a = p.act("part", `${k}:${part.value ?? ""}`); return done(a, focusAfter(p, "part", `${k}:`), false); }
    return NONE;
  }
  if (kind === "wheel") {
    const col = target.closest("[data-dp-wheel]"); if (!col || !ev.deltaY) return NONE;
    const k = col.getAttribute("data-dp-wheel") || "";
    const a = p.act("wheel", `${k}:${ev.deltaY > 0 ? 1 : -1}`);
    return done(a, focusAfter(p, "wheel", k));
  }
  const key = ev.key || "";
  if (key === "Escape" && p.open) { const a = p.act("close"); return done(a, "[data-dp-input]"); }
  const col = target.closest("[data-dp-wheel]");
  if (col && (key === "ArrowUp" || key === "ArrowDown")) {
    const k = col.getAttribute("data-dp-wheel") || "";
    const a = p.act("wheel", `${k}:${key === "ArrowDown" ? 1 : -1}`);
    return done(a, focusAfter(p, "wheel", k));
  }
  if (key === "Enter" && target.closest("[data-dp-input]")) { const el = target.closest("[data-dp-input]")!; const a = p.act("input", el.value ?? ""); return done(a, "[data-dp-input]", false); }
  const cell = target.closest("[data-dp-day]");
  if (cell && p.keyNav(key, ev.shiftKey === true)) return { handled: true, changed: false, repaint: true, focus: `[data-dp-day="${cssAttr(p.focusIso)}"]`, preventDefault: true };
  return NONE;
}
/** Ferme les calendriers déroulants ouverts (clic en dehors). Retourne les identifiants des sélecteurs modifiés. */
export function dpCloseOpen(pickers: Iterable<[string, DatePicker]>, exceptId = ""): string[] {
  const closed: string[] = [];
  for (const [id, p] of pickers) if (id !== exceptId && p.open) { p.open = false; p.viewMode = "days"; closed.push(id); }
  return closed;
}

export interface DpPopoverLike {
  style: { left: string };
  offsetWidth: number;
  getBoundingClientRect(): { left: number; right: number; top: number; bottom: number; width: number; height: number };
  classList: { add(c: string): void; remove(c: string): void };
  parentElement: { getBoundingClientRect(): { top: number; bottom: number } } | null;
}
/** Garde le calendrier déroulant dans la fenêtre : il passe au-dessus du champ s'il manque de place en bas et se décale s'il déborde à droite ou à gauche. */
export function dpPlacePopover(pop: DpPopoverLike, viewportW: number, viewportH: number): void {
  pop.classList.remove("is-up"); pop.style.left = "";
  const r = pop.getBoundingClientRect(), k = (pop.offsetWidth ? r.width / pop.offsetWidth : 1) || 1;
  if (r.bottom > viewportH - 8) { const host = pop.parentElement?.getBoundingClientRect(); if (host && host.top - r.height - 6 >= 8) pop.classList.add("is-up"); }
  const r2 = pop.getBoundingClientRect();
  let dx = 0;
  if (r2.right > viewportW - 8) dx = viewportW - 8 - r2.right;
  if (r2.left + dx < 8) dx = 8 - r2.left;
  if (dx) pop.style.left = `${dx / k}px`;
}
