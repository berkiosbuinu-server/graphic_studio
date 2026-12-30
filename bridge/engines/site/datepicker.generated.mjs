// FICHIER GÉNÉRÉ par scripts/generate-site-datepicker.mjs depuis studio/src/model/datepicker.ts — ne pas modifier à la main.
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
const fail = (message        )        => { throw new DatePickerError(message); };

// ───────────────────────────── types ─────────────────────────────
export const DP_STYLES = ["popup", "inline", "strip", "wheel", "fields"]         ;
                                                 
                                        
                                                             
                                                 
                                              
export const DP_STYLE_LABELS                          = {
  popup: "Déroulant (champ + calendrier)",
  inline: "Calendrier intégré",
  strip: "Bande de semaine",
  wheel: "Molettes",
  fields: "Listes jour / mois / année",
};

/** Taille et libellé proposés à la création d'un composant de chaque style (le Studio les réapplique au changement de style si l'utilisateur n'a pas redimensionné). */
export const DP_DEFAULT_SIZE                                            = {
  popup: { w: 300, h: 74 }, inline: { w: 320, h: 392 }, strip: { w: 440, h: 168 }, wheel: { w: 300, h: 258 }, fields: { w: 360, h: 96 },
};
export const DP_DEFAULT_TEXT                          = { popup: "Date", inline: "Choisir une date", strip: "", wheel: "", fields: "Date" };

                            
                 
               
                                                                             
                 
                                                                                                          
                 
                                   
                   
                       
                       
                       
                     
                    
                      
                                    
                 
                     
                                                            
              
              
                  
                  
                                                         
                    
                                                                    
                             
 
                                                        
                                                        

// ───────────────────────────── langues ─────────────────────────────
                
                                                                                                              
                                                                                                                                                     
                                                                                                                                                         
                                                                                                                                                 
 
                    
                                                                                                                
                                                    
 
const FR           = {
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
const EN           = {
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
export function localeOf(code        )           {
  const lang = String(code || "fr").toLowerCase().split(/[-_]/)[0];
  if (lang === "fr") return FR;
  if (lang === "en") return EN;
  return fail("Langue non prise en charge : « " + code + " ». Langues disponibles : fr (fr-FR) et en (en-US).");
}

// ───────────────────────────── calcul de dates (jours civils) ─────────────────────────────
const MIN_YEAR = 1000, MAX_YEAR = 9999;
const pad = (n        , w = 2)         => String(Math.abs(Math.trunc(n))).padStart(w, "0");
const norm = (s        )         => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const esc = (v         )         => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]          ));
const cap = (s        )         => s.charAt(0).toUpperCase() + s.slice(1);

export const toIso = (y        , m        , d        )         => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
export function daysInMonth(y        , m        )         {
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
/** « AAAA-MM-JJ » → { y, m (1-12), d }, ou null si le texte n'est pas une date réelle. */
export function parseIso(s        )             {
  const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ""));
  if (!mt) return null;
  const y = Number(mt[1]), m = Number(mt[2]), d = Number(mt[3]);
  if (y < MIN_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}
/** Numéro de jour depuis le 1970-01-01 (algorithme des jours civils). */
function dayNumber(y        , m        , d        )         {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function fromDayNumber(z0        )      {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}
const numOf = (iso        )         => { const p = parseIso(iso); return p ? dayNumber(p.y, p.m, p.d) : NaN; };
const isoOfNum = (n        )         => { const p = fromDayNumber(n); return toIso(p.y, p.m, p.d); };
/** 0 = dimanche … 6 = samedi. */
export function weekdayOf(iso        )         { return (((numOf(iso) % 7) + 7 + 4) % 7); }
export function addDays(iso        , n        )         { return isoOfNum(numOf(iso) + Math.trunc(n)); }
export function addMonths(iso        , n        )         {
  const p = parseIso(iso); if (!p) return iso;
  const total = p.y * 12 + (p.m - 1) + Math.trunc(n);
  const y = Math.floor(total / 12), m = total - y * 12 + 1;
  return toIso(y, m, Math.min(p.d, daysInMonth(y, m)));
}
export const diffDays = (a        , b        )         => numOf(b) - numOf(a);
export function startOfWeek(iso        , firstDay        )         { return addDays(iso, -((weekdayOf(iso) - firstDay + 7) % 7)); }
/** Numéro de semaine ISO 8601. */
export function isoWeekOf(iso        )         {
  const z = numOf(iso), wd = (weekdayOf(iso) + 6) % 7;
  const thursday = z - wd + 3, ty = fromDayNumber(thursday).y;
  return Math.floor((thursday - dayNumber(ty, 1, 1)) / 7) + 1;
}
/** Mois entiers écoulés entre deux dates (a ≤ b). */
function wholeMonths(a        , b        )         {
  const pa = parseIso(a) , pb = parseIso(b) ;
  let n = (pb.y - pa.y) * 12 + (pb.m - pa.m);
  if (pb.d < pa.d) n--;
  return Math.max(0, n);
}

// ───────────────────────────── formats et lecture de texte ─────────────────────────────
const FORMAT_PRESETS                         = { court: "", short: "", moyen: "d MMM yyyy", medium: "d MMM yyyy", iso: "yyyy-MM-dd" };
/** Accepte les jetons français JJ/AAAA (« JJ/MM/AAAA ») et les mots court, moyen, long, iso. */
export function resolveFormat(spec        , loc          )         {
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
export function formatDate(iso        , format        , loc           = FR)         {
  const p = parseIso(iso); if (!p) return "";
  const wd = weekdayOf(iso);
  return format.replace(/\[([^\]]*)\]|yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/g, (tok        , lit                    ) => {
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
const monthIndexByName = (name        )         => {
  const n = norm(name).replace(/\.$/, "");
  for (const loc of [FR, EN]) {
    const full = loc.months.findIndex((x) => norm(x) === n);
    if (full >= 0) return full + 1;
    const short = loc.monthsShort.findIndex((x) => norm(x).replace(/\.$/, "") === n);
    if (short >= 0) return short + 1;
  }
  return 0;
};
const UNITS                                        = {
  "": "d", j: "d", jour: "d", jours: "d", d: "d", day: "d", days: "d",
  s: "w", sem: "w", semaine: "w", semaines: "w", w: "w", week: "w", weeks: "w",
  m: "m", mois: "m", month: "m", months: "m",
  a: "y", an: "y", ans: "y", annee: "y", annees: "y", y: "y", year: "y", years: "y",
};
function shiftBy(iso        , n        , unit                       )         {
  return unit === "d" ? addDays(iso, n) : unit === "w" ? addDays(iso, n * 7) : unit === "m" ? addMonths(iso, n) : addMonths(iso, n * 12);
}
/**
 * Lit une date saisie ou écrite dans un script : 2026-12-25, 25/12/2026 (ou 12/25/2026 en anglais), « 25 décembre 2026 », « vendredi 25 décembre 2026 »,
 * « December 25, 2026 », aujourd'hui, demain, hier, +7, -3 jours, +2 semaines, +1 mois. Retourne l'ISO, ou « » pour un texte vide.
 */
export function parseDateText(text        , today        , loc           = FR)         {
  const raw = String(text ?? "").trim();
  if (!raw) return "";
  const w = norm(raw).replace(/’/g, "'");
  const bad = ()        => fail(`« ${raw} » n'est pas une date valide.`);
  const make = (y        , m        , d        )         => {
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
const WEEKDAY_WORDS                         = {};
[FR, EN].forEach((l) => l.days.forEach((name, i) => { WEEKDAY_WORDS[norm(name)] = i; WEEKDAY_WORDS[norm(name).slice(0, 3)] = i; }));
/** « samedi, dimanche », « sam,dim », « 0,6 », « weekend » → [0, 6]. */
export function parseWeekdays(text        )           {
  const out = new Set        ();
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
const COLORS                         = {
  vert: "#16a34a", green: "#16a34a", rouge: "#dc2626", red: "#dc2626", bleu: "#2563eb", blue: "#2563eb", orange: "#ea580c", violet: "#7c3aed", purple: "#7c3aed",
  gris: "#667085", gray: "#667085", grey: "#667085", jaune: "#ca8a04", yellow: "#ca8a04", rose: "#db2777", pink: "#db2777",
};
export function parseColor(text        )         {
  const t = String(text ?? "").trim();
  if (!t) return "";
  if (/^#[0-9a-f]{6}$/i.test(t)) return t.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(t)) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`.toLowerCase();
  return COLORS[norm(t)] ?? fail(`Couleur inconnue : « ${t} ». Écrivez #2563eb ou vert, rouge, bleu, orange, violet, gris, jaune, rose.`);
}
const FLAG_TRUE = ["vrai", "oui", "true", "1", "on", "actif", "yes"], FLAG_FALSE = ["faux", "non", "false", "0", "off", "inactif", "no"];
const flag = (v        , label        )          => {
  const w = norm(v);
  if (FLAG_TRUE.includes(w)) return true;
  if (FLAG_FALSE.includes(w)) return false;
  return fail(`${label} : écrivez vrai ou faux.`);
};
const STYLE_WORDS                          = {
  popup: "popup", deroulant: "popup", champ: "popup", liste: "popup", dropdown: "popup",
  inline: "inline", calendrier: "inline", integre: "inline", grille: "inline",
  strip: "strip", bande: "strip", semaine: "strip", week: "strip",
  wheel: "wheel", molette: "wheel", molettes: "wheel", rouleau: "wheel",
  fields: "fields", listes: "fields", champs: "fields", selects: "fields", segments: "fields",
};
export const parseStyle = (v        )          => STYLE_WORDS[norm(v)] ?? fail(`Style inconnu : « ${v} ». Styles : deroulant, calendrier, bande, molette, listes.`);
const parseDensity = (v        )            => ({ compact: "compact", compacte: "compact", normal: "normal", normale: "normal", comfortable: "comfortable", confortable: "comfortable", aeree: "comfortable" }                             )[norm(v)] ?? fail("Densité attendue : compacte, normale ou aérée.");

// ───────────────────────────── le sélecteur ─────────────────────────────
                                                                                     
const todayLocal = ()         => { const n = new Date(); return toIso(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const MAX_LIST = 4000;

export class DatePicker {
  options           ;
  /** Date choisie (mode simple) ou début de plage ; « » si aucune. */
  start = "";
  /** Fin de plage (mode plage) ; « » tant que la deuxième date n'est pas choisie. */
  end = "";
  viewY        ;
  viewM        ;
  viewMode         = "days";
  open = false;
  focusIso = "";
  stripStart = "";
  notice = "";
  marks = new Map                ();
  disabledDates = new Set        ();
  /** Parties saisies pour les styles « molette » et « listes » (0 = non choisie). */
  parts = { d: 0, m: 0, y: 0 };
          clock              ;
          formatAuto = true;
          firstDayAuto = true;

  constructor(init                     = {}, today               ) {
    this.clock = today ?? todayLocal;
    const loc = localeOf(init.locale ?? "fr-FR");
    this.options = {
      style: "popup", mode: "single", locale: init.locale ?? "fr-FR", format: loc.defaultFormat, firstDay: loc.firstDay, weekNumbers: false, todayButton: true, clearButton: true,
      shortcuts: false, readOnly: false, placeholder: "", accent: "#2563eb", density: "normal", min: "", max: "", yearMin: 0, yearMax: 0, stripDays: 7, disabledWeekdays: [],
    };
    for (const [k, v] of Object.entries(init)) if (v !== undefined && k in this.options) (this.options                                      )[k] = v;
    if (init.format !== undefined && init.format !== "") this.formatAuto = false;
    if (init.firstDay !== undefined) this.firstDayAuto = false;
    if (!(DP_STYLES                     ).includes(this.options.style)) this.options.style = "popup";
    const t = parseIso(this.today) ?? { y: 2026, m: 1, d: 1 };
    this.viewY = t.y; this.viewM = t.m;
    this.focusIso = this.today;
    this.ensureStrip(this.today);
  }

  get today()         { return this.clock(); }
  get loc()           { return localeOf(this.options.locale); }
  get isRange()          { return this.options.mode === "range" && (this.options.style === "popup" || this.options.style === "inline" || this.options.style === "strip"); }
  /** Années proposées par les styles « molette » et « listes ». */
  yearRange()                               {
    const t = parseIso(this.today) .y, o = this.options;
    let from = o.yearMin || t - 100, to = o.yearMax || t + 20;
    const mn = parseIso(o.min), mx = parseIso(o.max);
    if (mn) from = Math.max(from, mn.y);
    if (mx) to = Math.min(to, mx.y);
    return from > to ? { from: to, to: from } : { from, to };
  }

  // ── valeurs ──
  /** Lit une date (texte libre) et retourne l'ISO ; « » pour un texte vide. */
  normalize(text        )         { return parseDateText(text, this.today, this.loc); }
  format(iso        , format         )         { return formatDate(iso, format === undefined ? this.options.format : resolveFormat(format, this.loc), this.loc); }
  long(iso        )         { return formatDate(iso, this.loc.ui.longFormat, this.loc); }
  /** Raison pour laquelle une date n'est pas choisissable, ou « » si elle l'est. */
  unavailableReason(iso        )         {
    const o = this.options;
    if (o.min && iso < o.min) return `avant le ${this.format(o.min)}`;
    if (o.max && iso > o.max) return `après le ${this.format(o.max)}`;
    if (o.disabledWeekdays.includes(weekdayOf(iso))) return `un ${this.loc.days[weekdayOf(iso)]} n'est pas disponible`;
    if (this.disabledDates.has(iso)) return "jour désactivé";
    return "";
  }
  isDisabled(iso        )          { return this.unavailableReason(iso) !== ""; }
          requireAvailable(iso        )       {
    const why = this.unavailableReason(iso);
    if (why) fail(`La date ${this.format(iso)} n'est pas disponible (${why}).`);
  }
          touch(iso        )       {
    const p = parseIso(iso); if (!p) return;
    this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.ensureStrip(iso); this.syncParts();
  }
          syncParts()       {
    const p = parseIso(this.start);
    if (p) this.parts = { d: p.d, m: p.m, y: p.y };
    else if (!this.start && this.parts.d && this.parts.m && this.parts.y) this.parts = { d: 0, m: 0, y: 0 };
  }
          ensureStrip(iso        )       {
    const n = this.options.stripDays, a = this.stripStart;
    if (!a || diffDays(a, iso) < 0 || diffDays(a, iso) >= n) this.stripStart = n === 7 ? startOfWeek(iso, this.options.firstDay) : addDays(iso, -Math.floor(n / 2));
  }
  /** Date seule (mode simple) ou début de plage. Un texte vide efface. */
  set(text        )       {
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
  setRange(a        , b        )       {
    const s = this.normalize(a), e = this.normalize(b);
    if (!s) { this.clear(); return; }
    this.requireAvailable(s);
    if (e) {
      if (e < s) fail(`La date de fin (${this.format(e)}) précède la date de début (${this.format(s)}).`);
      this.requireAvailable(e);
    }
    this.start = s; this.end = e; this.notice = ""; this.touch(s);
  }
  clear()       { this.start = ""; this.end = ""; this.notice = ""; this.parts = { d: 0, m: 0, y: 0 }; }
  get filled()          { return this.start !== ""; }
  /** Valeur lue par le code : la date, ou « début / fin » en mode plage (« début » seul si la fin n'est pas choisie). */
  valueText()         { return this.isRange && this.end ? `${this.start} / ${this.end}` : this.start; }
  /** Écrit une valeur dans le même format que valueText (utilisé par « définir » sur le composant). */
  setFromText(text        )       { this.set(text); }
  state()                                      { return !this.start ? "vide" : this.isRange ? (this.end ? "plage" : "debut") : "date"; }
  /** Texte du champ (style déroulant) et des résumés. */
  display()         {
    if (!this.start) return "";
    if (!this.isRange) return this.format(this.start);
    return this.end ? `${this.format(this.start)} – ${this.format(this.end)}` : `${this.format(this.start)} – …`;
  }
  summary()         {
    const u = this.loc.ui;
    if (!this.start) return u.none;
    if (!this.isRange) return `${u.selection} : ${this.long(this.start)}`;
    return this.end ? `${u.from} ${this.long(this.start)} ${u.to} ${this.long(this.end)}` : `${u.from} ${this.long(this.start)} — ${u.pickEnd}`;
  }
  rangeLength(unit        )         {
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
  shift(n        , unit        )       {
    if (!this.start) fail("Aucune date à déplacer : le sélecteur est vide.");
    const u = UNITS[norm(unit).replace(/s$/, "")] ?? UNITS[norm(unit)] ?? fail("Unité attendue : jour, semaine, mois ou annee.");
    const s = shiftBy(this.start, n, u), e = this.end ? shiftBy(this.end, n, u) : "";
    this.requireAvailable(s); if (e) this.requireAvailable(e);
    this.start = s; this.end = e; this.touch(s);
  }
  gotoMonth(iso        )       { const p = parseIso(iso) ?? fail("Date attendue."); this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.viewMode = "days"; this.ensureStrip(iso); }

  // ── limites, jours désactivés, repères ──
  setLimits(min        , max        )       {
    const a = this.normalize(min), b = this.normalize(max);
    if (a && b && a > b) fail("La date minimale suit la date maximale.");
    this.options.min = a; this.options.max = b;
    this.revalidate();
  }
  /** Jours de la semaine désactivés (« samedi, dimanche », « weekend », « aucun »). */
  setDisabledWeekdays(text        )       { this.options.disabledWeekdays = parseWeekdays(text); this.revalidate(); }
  /** Une date choisie qui n'est plus disponible après un changement de limites ou de jours désactivés est effacée (la valeur reste toujours valide). */
          revalidate()       {
    if (this.start && this.isDisabled(this.start)) this.clear();
    else if (this.end && this.isDisabled(this.end)) this.end = "";
  }
  setDisabledDates(text        )       {
    const set = new Set        ();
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
  setMarks(text        )       {
    this.marks.clear();
    for (const line of String(text ?? "").split("\n").map((s) => s.trim()).filter(Boolean)) {
      const [d, label = "", color = ""] = line.split("|").map((s) => s.trim());
      this.addMark(d, label, color);
    }
  }
  addMark(dates        , label = "", color = "")       {
    const c = parseColor(color);
    for (const part of String(dates).split(/[;,]+/).map((s) => s.trim()).filter(Boolean)) {
      const iso = this.normalize(part);
      this.marks.set(iso, { label: label.slice(0, 80), color: c });
      if (this.marks.size > MAX_LIST) fail("Trop de repères (4 000 au plus).");
    }
  }

  // ── options nommées (commande dp-option) ──
  setOption(name        , value        )       {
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
  setStyle(style         )       {
    this.options.style = style; this.open = false; this.viewMode = "days";
    if (!this.isRange && this.end) this.end = "";
    this.ensureStrip(this.start || this.today); this.syncParts();
  }
  setMode(mode        )       {
    this.options.mode = mode;
    if (mode === "single") this.end = "";
    this.notice = "";
  }

  // ── sélection par l'utilisateur ──
  /** Choisit un jour. Retourne vrai quand la sélection est complète (plage : arrivée et départ choisis). */
  pick(iso        )          {
    const why = this.unavailableReason(iso);
    if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }
    this.notice = "";
    let complete         ;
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
          shortcutRange(id        )                           {
    const t = this.today;
    switch (id) {
      case "today": return { s: t, e: t };
      case "tomorrow": return { s: addDays(t, 1), e: addDays(t, 1) };
      case "week": return { s: addDays(t, 7), e: addDays(t, 7) };
      case "last7": return { s: addDays(t, -6), e: t };
      case "last30": return { s: addDays(t, -29), e: t };
      case "thismonth": { const p = parseIso(t) ; return { s: toIso(p.y, p.m, 1), e: toIso(p.y, p.m, daysInMonth(p.y, p.m)) }; }
      default: return fail(`Raccourci inconnu : « ${id} ».`);
    }
  }
  shortcut(id        )          {
    const { s, e } = this.shortcutRange(id);
    if (this.isRange) {
      for (const d of [s, e]) { const why = this.unavailableReason(d); if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; } }
      this.start = s; this.end = e; this.notice = ""; this.touch(s);
      if (this.options.style === "popup") this.open = false;
      return true;
    }
    return this.pick(s);
  }
  navigate(delta        )       {
    if (this.viewMode === "years") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + 12 * delta)); return; }
    if (this.viewMode === "months") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + delta)); return; }
    const total = this.viewY * 12 + (this.viewM - 1) + delta;
    this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, Math.floor(total / 12))); this.viewM = total - Math.floor(total / 12) * 12 + 1;
    if (this.viewY === MAX_YEAR && this.viewM > 12) this.viewM = 12;
  }
  stripShift(delta        )       { this.stripStart = addDays(this.stripStart, delta * this.options.stripDays); }
  /** Navigation au clavier dans une grille de jours : flèches, Début/Fin, PageHaut/PageBas (Maj : année). Retourne vrai si la touche est gérée. */
  keyNav(key        , shift = false)          {
    const base = this.focusIso || this.start || this.today;
    let next        ;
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
    const p = parseIso(next) ;
    this.focusIso = next; this.viewY = p.y; this.viewM = p.m; this.viewMode = "days"; this.ensureStrip(next);
    return true;
  }

  // ── styles « molette » et « listes » ──
  /** Nombre de jours du mois courant des parties (31 si le mois n'est pas encore choisi). */
  partDays()         { return this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : this.parts.m ? daysInMonth(2024, this.parts.m) : 31; }
  /** Vrai si choisir « n » pour cette partie donnerait une date indisponible. */
  partDisabled(part        , n        )          {
    const p = { ...this.parts };
    if (part === "day") p.d = n; else if (part === "month") p.m = n; else p.y = n;
    if (!(p.d && p.m && p.y)) return false;
    return this.isDisabled(toIso(p.y, p.m, Math.min(p.d, daysInMonth(p.y, p.m))));
  }
  /** Change une partie. `fill` (molette) complète les autres parties avec aujourd'hui ; sans lui (listes), la date reste vide tant que les trois parties ne sont pas choisies. */
  setPart(part        , n        , fill = false)          {
    const before = this.start;
    const next = { ...this.parts };
    if (fill && !(next.d && next.m && next.y)) { const b = parseIso(this.start || this.today) ; if (!next.d) next.d = b.d; if (!next.m) next.m = b.m; if (!next.y) next.y = b.y; }
    if (part === "day") next.d = n; else if (part === "month") next.m = n; else next.y = n;
    if (next.d && next.m && next.y) {
      const d = Math.min(next.d, daysInMonth(next.y, next.m)), iso = toIso(next.y, next.m, d);
      const why = this.unavailableReason(iso);
      if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }
      this.notice = ""; this.start = iso; this.end = ""; this.parts = { d, m: next.m, y: next.y }; this.touch(iso);
    } else { this.parts = next; this.start = ""; this.end = ""; this.notice = ""; }
    return this.start !== before;
  }
  wheelStep(part        , delta        )          {
    const base = parseIso(this.start || this.today) , yr = this.yearRange();
    const cur = this.parts[part === "day" ? "d" : part === "month" ? "m" : "y"] || (part === "day" ? base.d : part === "month" ? base.m : base.y);
    const lim = part === "day" ? [1, this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : daysInMonth(base.y, base.m)] : part === "month" ? [1, 12] : [yr.from, yr.to];
    return this.setPart(part, Math.min(lim[1], Math.max(lim[0], cur + delta)), true);
  }

  // ── événements de l'interface ──
          signature()         { return JSON.stringify([this.start, this.end, this.viewY, this.viewM, this.viewMode, this.open, this.focusIso, this.stripStart, this.notice, this.parts]); }
  /** Point d'entrée unique des interactions (attributs data-dp-act / data-dp-val du HTML rendu). */
  act(action        , val = "")              {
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
                          
                                                                                                                                                                 
                                                                                                                                                                    
                                                                                                                                                        
 
/** Construit un sélecteur depuis les propriétés du composant (Studio) ou de sa configuration (site web). Une configuration invalide est signalée par `notice`. */
export function datePickerFromProps(w         , today               )             {
  const style          = (DP_STYLES                     ).includes(w.dpStyle ?? "") ? (w.dpStyle           ) : "popup";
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
export function runDatePickerOp(p            , op        , args          )                {
  const need = (n        )       => { if (args.length < n) fail(`Il manque ${n - args.length} argument${n - args.length > 1 ? "s" : ""} pour cette commande.`); };
  const fmt = (iso        , f         )         => {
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
                                  
                                                     
             
                                            
                 
                        
                 
 
const ICON_CAL = `<svg class="dp2-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 2.5v3M17 2.5v3M3.5 9.5h17M5 4.5h14A1.5 1.5 0 0 1 20.5 6v13a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const navBtn = (act        , glyph        , label        , disabled = false)         =>
  `<button type="button" class="dp2-nav" data-dp-act="${act}" aria-label="${esc(label)}" title="${esc(label)}"${disabled ? " disabled" : ""}>${glyph}</button>`;

function monthOutOfLimits(p            , y        , m        )          {
  const first = toIso(y, m, 1), last = toIso(y, m, daysInMonth(y, m));
  return Boolean((p.options.max && first > p.options.max) || (p.options.min && last < p.options.min));
}
function dayCell(p            , iso        , tab        , view                                 )         {
  const pi = parseIso(iso) , today = p.today === iso;
  const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : iso === p.start;
  const inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;
  const off = p.isDisabled(iso), mark = p.marks.get(iso);
  const cls = ["dp2-day", (isStart || isEnd) && "is-selected", p.isRange && isStart && "is-start", p.isRange && isEnd && p.end && "is-end", inRange && "is-inrange", today && "is-today", off && "is-disabled",
    view && (pi.y !== view.y || pi.m !== view.m) && "is-out", mark && "has-mark"].filter(Boolean).join(" ");
  const label = `${p.long(iso)}${mark?.label ? `, ${mark.label}` : ""}`;
  return `<button type="button" class="${cls}" role="gridcell" data-dp-act="day" data-dp-val="${iso}" data-dp-day="${iso}" tabindex="${iso === tab ? 0 : -1}" aria-label="${esc(label)}" aria-selected="${isStart || isEnd || Boolean(inRange)}"${off ? ` aria-disabled="true"` : ""}${today ? ` aria-current="date"` : ""}${mark?.label ? ` title="${esc(mark.label)}"` : ""}><span class="dp2-num">${pi.d}</span>${mark ? `<i class="dp2-dot"${mark.color ? ` style="background:${mark.color}"` : ""} aria-hidden="true"></i>` : ""}</button>`;
}
function daysGrid(p            )         {
  const o = p.options, L = p.loc, first = toIso(p.viewY, p.viewM, 1), start = startOfWeek(first, o.firstDay);
  const inGrid = (iso        )          => diffDays(start, iso) >= 0 && diffDays(start, iso) < 42;
  const tab = inGrid(p.focusIso) && parseIso(p.focusIso) .m === p.viewM ? p.focusIso : first;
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
function monthsGrid(p            )         {
  const L = p.loc, sel = parseIso(p.start), cur = parseIso(p.today) ;
  return `<div class="dp2-pick" role="group" aria-label="${esc(L.ui.month)}">${L.monthsShort.map((name, i) => {
    const m = i + 1, off = monthOutOfLimits(p, p.viewY, m);
    return `<button type="button" class="dp2-cell${sel && sel.y === p.viewY && sel.m === m ? " is-selected" : ""}${cur.y === p.viewY && cur.m === m ? " is-today" : ""}${off ? " is-disabled" : ""}" data-dp-act="month" data-dp-val="${m}" aria-label="${esc(cap(L.months[i]))} ${p.viewY}"${off ? ` aria-disabled="true"` : ""}>${esc(cap(name.replace(/\.$/, "")))}</button>`;
  }).join("")}</div>`;
}
function yearsGrid(p            )         {
  const L = p.loc, first = Math.floor(p.viewY / 12) * 12, sel = parseIso(p.start), cur = parseIso(p.today) ;
  let cells = "";
  for (let y = first; y < first + 12; y++) {
    const off = (p.options.min && y < parseIso(p.options.min) .y) || (p.options.max && y > parseIso(p.options.max) .y);
    cells += `<button type="button" class="dp2-cell${sel && sel.y === y ? " is-selected" : ""}${cur.y === y ? " is-today" : ""}${off ? " is-disabled" : ""}" data-dp-act="year" data-dp-val="${y}"${off ? ` aria-disabled="true"` : ""}>${y}</button>`;
  }
  return `<div class="dp2-pick" role="group" aria-label="${esc(L.ui.year)}">${cells}</div>`;
}
function footer(p            )         {
  const o = p.options, u = p.loc.ui;
  const chips           = [];
  if (o.shortcuts) {
    const list                     = p.isRange ? [["last7", u.last7], ["last30", u.last30], ["thismonth", u.thisMonth]] : [["tomorrow", u.tomorrow], ["week", u.inWeek]];
    for (const [id, label] of list) chips.push(`<button type="button" class="dp2-chip" data-dp-act="shortcut" data-dp-val="${id}">${esc(label)}</button>`);
  }
  if (o.todayButton && !p.isRange) chips.unshift(`<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>`);
  if (o.clearButton && p.start) chips.push(`<button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button>`);
  return chips.length ? `<div class="dp2-foot">${chips.join("")}</div>` : "";
}
function calendarHtml(p            )         {
  const L = p.loc, u = L.ui;
  const title = p.viewMode === "days" ? `${cap(L.months[p.viewM - 1])} ${p.viewY}` : p.viewMode === "months" ? String(p.viewY) : `${Math.floor(p.viewY / 12) * 12} – ${Math.floor(p.viewY / 12) * 12 + 11}`;
  const prev = p.viewMode === "days" ? u.prevMonth : p.viewMode === "months" ? u.prevYear : u.prevYears;
  const next = p.viewMode === "days" ? u.nextMonth : p.viewMode === "months" ? u.nextYear : u.nextYears;
  const body = p.viewMode === "days" ? daysGrid(p) : p.viewMode === "months" ? monthsGrid(p) : yearsGrid(p);
  return `<div class="dp2-cal"><div class="dp2-head">${navBtn("prev", "‹", prev)}<button type="button" class="dp2-title" data-dp-act="title" aria-live="polite" aria-label="${esc(`${title} — ${u.chooseView}`)}">${esc(title)}<span class="dp2-caret" aria-hidden="true">▾</span></button>${navBtn("next", "›", next)}</div>${body}${footer(p)}</div>`;
}
const noticeHtml = (p            )         => p.notice ? `<div class="dp2-notice" role="alert">${esc(p.notice)}</div>` : "";
const summaryHtml = (p            )         => `<p class="dp2-summary" aria-live="polite">${esc(p.summary())}</p>`;

function popupHtml(p            , r                 )         {
  const u = p.loc.ui, o = p.options, ph = o.placeholder || (p.isRange ? u.placeholderRange : u.placeholder);
  const name = esc(r.label || r.title || u.placeholder);
  const field = `<div class="dp2-field"><input class="dp2-input" type="text" data-dp-input data-dp-act="open" value="${esc(p.display())}" placeholder="${esc(ph)}" aria-label="${name}" aria-haspopup="dialog" aria-expanded="${p.open}" autocomplete="off" spellcheck="false"${o.readOnly ? " readonly" : ""}>`
    + `<button type="button" class="dp2-iconbtn" data-dp-act="toggle" aria-label="${esc(u.open)}" aria-expanded="${p.open}" title="${esc(u.open)}"${o.readOnly ? " disabled" : ""}>${ICON_CAL}</button></div>`;
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}${field}${noticeHtml(p)}${p.open ? `<div class="dp2-pop" role="dialog" aria-label="${esc(u.calendar)}">${calendarHtml(p)}</div>` : ""}`;
}
function inlineHtml(p            , r                 )         {
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}${calendarHtml(p)}${noticeHtml(p)}${summaryHtml(p)}`;
}
function stripHtml(p            , r                 )         {
  const L = p.loc, u = L.ui, o = p.options, a = p.stripStart, b = addDays(a, o.stripDays - 1);
  const pa = parseIso(a) , pb = parseIso(b) ;
  const title = pa.y === pb.y && pa.m === pb.m ? `${cap(L.months[pa.m - 1])} ${pa.y}` : pa.y === pb.y ? `${cap(L.months[pa.m - 1])} – ${L.months[pb.m - 1]} ${pa.y}` : `${cap(L.monthsShort[pa.m - 1])} ${pa.y} – ${L.monthsShort[pb.m - 1]} ${pb.y}`;
  const tab = diffDays(a, p.focusIso) >= 0 && diffDays(a, p.focusIso) < o.stripDays ? p.focusIso : (p.start && diffDays(a, p.start) >= 0 && diffDays(a, p.start) < o.stripDays ? p.start : a);
  let days = "";
  for (let i = 0; i < o.stripDays; i++) {
    const iso = addDays(a, i), pi = parseIso(iso) , wd = weekdayOf(iso), off = p.isDisabled(iso), mark = p.marks.get(iso);
    const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : isStart, inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;
    const cls = ["dp2-sday", (isStart || isEnd) && "is-selected", inRange && "is-inrange", p.today === iso && "is-today", off && "is-disabled", mark && "has-mark"].filter(Boolean).join(" ");
    days += `<button type="button" class="${cls}" data-dp-act="day" data-dp-val="${iso}" data-dp-day="${iso}" tabindex="${iso === tab ? 0 : -1}" aria-label="${esc(`${p.long(iso)}${mark?.label ? `, ${mark.label}` : ""}`)}" aria-pressed="${isStart || isEnd || Boolean(inRange)}"${off ? ` aria-disabled="true"` : ""}${p.today === iso ? ` aria-current="date"` : ""}><span class="dp2-sdow">${esc(L.daysShort[wd].replace(/\.$/, ""))}</span><span class="dp2-snum">${pi.d}</span>${mark ? `<i class="dp2-dot"${mark.color ? ` style="background:${mark.color}"` : ""} aria-hidden="true"></i>` : `<i class="dp2-dot dp2-dot--none" aria-hidden="true"></i>`}</button>`;
  }
  const todayBtn = o.todayButton ? `<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>` : "";
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-shead">${navBtn("strip-prev", "‹", u.prevWeek)}<span class="dp2-stitle" aria-live="polite">${esc(title)}</span>${navBtn("strip-next", "›", u.nextWeek)}${todayBtn}</div><div class="dp2-sdays" role="group" aria-label="${esc(title)}">${days}</div>${noticeHtml(p)}${summaryHtml(p)}`;
}
function wheelColumn(p            , part        )         {
  const L = p.loc, base = parseIso(p.start || p.today) ;
  const key = part === "day" ? "d" : part === "month" ? "m" : "y";
  const pending = !p.start;
  const yr = p.yearRange();
  const lo = part === "year" ? yr.from : 1, hi = part === "day" ? (p.parts.m && p.parts.y ? daysInMonth(p.parts.y, p.parts.m) : daysInMonth(base.y, base.m)) : part === "month" ? 12 : yr.to;
  const cur = Math.min(hi, Math.max(lo, p.parts[key] || base[key]));
  const text = (n        )         => part === "month" ? cap(L.monthsShort[n - 1].replace(/\.$/, "")) : part === "day" ? pad(n) : String(n);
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
function wheelHtml(p            , r                 )         {
  const u = p.loc.ui, o = p.options;
  const todayBtn = o.todayButton ? `<button type="button" class="dp2-chip dp2-chip--accent" data-dp-act="today">${esc(u.today)}</button>` : "";
  const clearBtn = o.clearButton && p.start ? `<button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button>` : "";
  const order           = p.loc.code === "en" ? ["month", "day", "year"] : ["day", "month", "year"];
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-wheel" role="group" aria-label="${esc(r.label || r.title || u.placeholder)}"><div class="dp2-wband" aria-hidden="true"></div>${order.map((part) => wheelColumn(p, part)).join("")}</div>${todayBtn || clearBtn ? `<div class="dp2-foot">${todayBtn}${clearBtn}</div>` : ""}${noticeHtml(p)}${summaryHtml(p)}`;
}
function fieldsHtml(p            , r                 )         {
  const L = p.loc, u = L.ui, yr = p.yearRange(), o = p.options;
  const sel = (part        , name        , values          , text                       )         => {
    const key = part === "day" ? "d" : part === "month" ? "m" : "y", cur = p.parts[key];
    return `<label class="dp2-sel"><span class="dp2-sel-name">${esc(name)}</span><select class="dp2-select" data-dp-part="${part}" aria-label="${esc(name)}"><option value=""${cur ? "" : " selected"}>${esc(name)}</option>${values.map((n) => `<option value="${n}"${cur === n ? " selected" : ""}${p.partDisabled(part, n) ? " disabled" : ""}>${esc(text(n))}</option>`).join("")}</select></label>`;
  };
  const days = Array.from({ length: p.partDays() }, (_, i) => i + 1), months = Array.from({ length: 12 }, (_, i) => i + 1), years = Array.from({ length: yr.to - yr.from + 1 }, (_, i) => yr.from + i);
  const parts = { day: sel("day", u.day, days, (n) => String(n)), month: sel("month", u.month, months, (n) => cap(L.months[n - 1])), year: sel("year", u.year, years, (n) => String(n)) };
  const order           = L.code === "en" ? ["month", "day", "year"] : ["day", "month", "year"];
  const clearBtn = o.clearButton && (p.start || p.parts.d || p.parts.m || p.parts.y) ? `<div class="dp2-foot"><button type="button" class="dp2-chip dp2-chip--quiet" data-dp-act="clear">${esc(u.clear)}</button></div>` : "";
  return `${r.title ? `<div class="dp2-label">${esc(r.title)}</div>` : ""}<div class="dp2-fields" role="group" aria-label="${esc(r.label || r.title || u.placeholder)}">${order.map((k) => parts[k]).join("")}</div>${clearBtn}${noticeHtml(p)}${p.start ? summaryHtml(p) : ""}`;
}
/** HTML complet du composant. Les attributs data-dp-act, data-dp-val, data-dp-input, data-dp-part et data-dp-wheel sont lus par dpDispatch. */
export function renderDatePicker(p            , r                 )         {
  const o = p.options;
  const inner = o.style === "popup" ? popupHtml(p, r) : o.style === "inline" ? inlineHtml(p, r) : o.style === "strip" ? stripHtml(p, r) : o.style === "wheel" ? wheelHtml(p, r) : fieldsHtml(p, r);
  const accent = /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : "#2563eb";
  return `<div class="dp2 dp2--${o.style} dp2--${o.density}${p.open ? " is-open" : ""}${o.readOnly ? " is-readonly" : ""}${p.isRange ? " is-range" : ""}" data-dp="${esc(r.id)}" style="--dp-accent:${accent}">${inner}</div>`;
}

// ───────────────────────────── événements partagés (Studio et site web) ─────────────────────────────
                                                                                                                                             
                                                                                                                                                                                                                                             
const NONE                   = { handled: false, changed: false, repaint: false, focus: null, preventDefault: false };
const cssAttr = (v        )         => v.replace(/["\\]/g, "\\$&");
function focusAfter(p            , action        , val        )                {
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
export function dpDispatch(p            , kind                                          , target               , ev                                                        = {})                   {
  const done = (a             , focus               , prevent = true)                   => ({ handled: a.handled, changed: a.changed, repaint: a.repaint, focus, preventDefault: prevent && a.handled });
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
  if (key === "Enter" && target.closest("[data-dp-input]")) { const el = target.closest("[data-dp-input]") ; const a = p.act("input", el.value ?? ""); return done(a, "[data-dp-input]", false); }
  const cell = target.closest("[data-dp-day]");
  if (cell && p.keyNav(key, ev.shiftKey === true)) return { handled: true, changed: false, repaint: true, focus: `[data-dp-day="${cssAttr(p.focusIso)}"]`, preventDefault: true };
  return NONE;
}
/** Ferme les calendriers déroulants ouverts (clic en dehors). Retourne les identifiants des sélecteurs modifiés. */
export function dpCloseOpen(pickers                                , exceptId = "")           {
  const closed           = [];
  for (const [id, p] of pickers) if (id !== exceptId && p.open) { p.open = false; p.viewMode = "days"; closed.push(id); }
  return closed;
}

                                
                          
                      
                                                                                                                       
                                                               
                                                                                     
 
/** Garde le calendrier déroulant dans la fenêtre : il passe au-dessus du champ s'il manque de place en bas et se décale s'il déborde à droite ou à gauche. */
export function dpPlacePopover(pop               , viewportW        , viewportH        )       {
  pop.classList.remove("is-up"); pop.style.left = "";
  const r = pop.getBoundingClientRect(), k = (pop.offsetWidth ? r.width / pop.offsetWidth : 1) || 1;
  if (r.bottom > viewportH - 8) { const host = pop.parentElement?.getBoundingClientRect(); if (host && host.top - r.height - 6 >= 8) pop.classList.add("is-up"); }
  const r2 = pop.getBoundingClientRect();
  let dx = 0;
  if (r2.right > viewportW - 8) dx = viewportW - 8 - r2.right;
  if (r2.left + dx < 8) dx = 8 - r2.left;
  if (dx) pop.style.left = `${dx / k}px`;
}


/** Script à publier (datepicker.js) : moteur + activation des sélecteurs de la page. */
export const DATEPICKER_CLIENT_JS = "/* BERKIOS GRAPHIC — sélecteurs de date du site web (généré). */\n(function () {\n\"use strict\";\n// BERKIOS GRAPHIC v0.7.309 — composant « Sélecteur de date » moderne (DatePicker : 5 styles, responsive, piloté par le code).\n//\n// Module pur : sans DOM global, sans eval, sans dépendance. Il contient\n//   • le calcul de dates (jours civils, sans fuseau horaire : « 2026-12-25 » reste « 2026-12-25 » partout) ;\n//   • le modèle du sélecteur (valeur, plage, limites, jours désactivés, repères, navigation, molettes, listes) ;\n//   • les opérations appelées par les commandes BERKIOS CODE « dp-* » (voir runDatePickerOp) ;\n//   • le rendu HTML des 5 styles (renderDatePicker) et un répartiteur d'événements unique (dpDispatch) que le Studio et le site web partagent :\n//     chaque hôte traduit seulement un événement du navigateur en appel dpDispatch, puis redessine.\n//\n// Convention : toutes les valeurs affichées sont échappées ; les dates s'échangent au format ISO « AAAA-MM-JJ » ; langues : fr et en.\n\nclass DatePickerError extends Error {}\nconst fail = (message        )        => { throw new DatePickerError(message); };\n\n// ───────────────────────────── types ─────────────────────────────\nconst DP_STYLES = [\"popup\", \"inline\", \"strip\", \"wheel\", \"fields\"]         ;\n                                                 \n                                        \n                                                             \n                                                 \n                                              \nconst DP_STYLE_LABELS                          = {\n  popup: \"Déroulant (champ + calendrier)\",\n  inline: \"Calendrier intégré\",\n  strip: \"Bande de semaine\",\n  wheel: \"Molettes\",\n  fields: \"Listes jour / mois / année\",\n};\n\n/** Taille et libellé proposés à la création d'un composant de chaque style (le Studio les réapplique au changement de style si l'utilisateur n'a pas redimensionné). */\nconst DP_DEFAULT_SIZE                                            = {\n  popup: { w: 300, h: 74 }, inline: { w: 320, h: 392 }, strip: { w: 440, h: 168 }, wheel: { w: 300, h: 258 }, fields: { w: 360, h: 96 },\n};\nconst DP_DEFAULT_TEXT                          = { popup: \"Date\", inline: \"Choisir une date\", strip: \"\", wheel: \"\", fields: \"Date\" };\n\n                            \n                 \n               \n                                                                             \n                 \n                                                                                                          \n                 \n                                   \n                   \n                       \n                       \n                       \n                     \n                    \n                      \n                                    \n                 \n                     \n                                                            \n              \n              \n                  \n                  \n                                                         \n                    \n                                                                    \n                             \n \n                                                        \n                                                        \n\n// ───────────────────────────── langues ─────────────────────────────\n                \n                                                                                                              \n                                                                                                                                                     \n                                                                                                                                                         \n                                                                                                                                                 \n \n                    \n                                                                                                                \n                                                    \n \nconst FR           = {\n  code: \"fr\",\n  months: [\"janvier\", \"février\", \"mars\", \"avril\", \"mai\", \"juin\", \"juillet\", \"août\", \"septembre\", \"octobre\", \"novembre\", \"décembre\"],\n  monthsShort: [\"janv.\", \"févr.\", \"mars\", \"avr.\", \"mai\", \"juin\", \"juil.\", \"août\", \"sept.\", \"oct.\", \"nov.\", \"déc.\"],\n  days: [\"dimanche\", \"lundi\", \"mardi\", \"mercredi\", \"jeudi\", \"vendredi\", \"samedi\"],\n  daysShort: [\"dim.\", \"lun.\", \"mar.\", \"mer.\", \"jeu.\", \"ven.\", \"sam.\"],\n  daysMin: [\"Di\", \"Lu\", \"Ma\", \"Me\", \"Je\", \"Ve\", \"Sa\"],\n  defaultFormat: \"dd/MM/yyyy\", firstDay: 1,\n  ui: {\n    placeholder: \"Choisir une date\", placeholderRange: \"Choisir une période\", open: \"Ouvrir le calendrier\", calendar: \"Calendrier\", today: \"Aujourd'hui\", clear: \"Effacer\",\n    prevMonth: \"Mois précédent\", nextMonth: \"Mois suivant\", prevYear: \"Année précédente\", nextYear: \"Année suivante\", prevYears: \"Années précédentes\", nextYears: \"Années suivantes\",\n    prevWeek: \"Semaine précédente\", nextWeek: \"Semaine suivante\", chooseView: \"Choisir le mois ou l'année\", week: \"Sem.\", day: \"Jour\", month: \"Mois\", year: \"Année\",\n    none: \"Aucune date choisie\", selection: \"Sélection\", from: \"Du\", to: \"au\", pickEnd: \"Choisissez la date de fin.\",\n    tomorrow: \"Demain\", inWeek: \"Dans 1 semaine\", last7: \"7 derniers jours\", last30: \"30 derniers jours\", thisMonth: \"Ce mois-ci\", unavailable: \"Date non disponible\",\n    wheelHint: \"Flèches haut/bas ou molette pour changer\", longFormat: \"dddd d MMMM yyyy\",\n  },\n};\nconst EN           = {\n  code: \"en\",\n  months: [\"January\", \"February\", \"March\", \"April\", \"May\", \"June\", \"July\", \"August\", \"September\", \"October\", \"November\", \"December\"],\n  monthsShort: [\"Jan\", \"Feb\", \"Mar\", \"Apr\", \"May\", \"Jun\", \"Jul\", \"Aug\", \"Sep\", \"Oct\", \"Nov\", \"Dec\"],\n  days: [\"Sunday\", \"Monday\", \"Tuesday\", \"Wednesday\", \"Thursday\", \"Friday\", \"Saturday\"],\n  daysShort: [\"Sun\", \"Mon\", \"Tue\", \"Wed\", \"Thu\", \"Fri\", \"Sat\"],\n  daysMin: [\"Su\", \"Mo\", \"Tu\", \"We\", \"Th\", \"Fr\", \"Sa\"],\n  defaultFormat: \"MM/dd/yyyy\", firstDay: 0,\n  ui: {\n    placeholder: \"Pick a date\", placeholderRange: \"Pick a period\", open: \"Open calendar\", calendar: \"Calendar\", today: \"Today\", clear: \"Clear\",\n    prevMonth: \"Previous month\", nextMonth: \"Next month\", prevYear: \"Previous year\", nextYear: \"Next year\", prevYears: \"Previous years\", nextYears: \"Next years\",\n    prevWeek: \"Previous week\", nextWeek: \"Next week\", chooseView: \"Choose month or year\", week: \"Wk\", day: \"Day\", month: \"Month\", year: \"Year\",\n    none: \"No date selected\", selection: \"Selected\", from: \"From\", to: \"to\", pickEnd: \"Pick the end date.\",\n    tomorrow: \"Tomorrow\", inWeek: \"In 1 week\", last7: \"Last 7 days\", last30: \"Last 30 days\", thisMonth: \"This month\", unavailable: \"Date not available\",\n    wheelHint: \"Up/down arrows or wheel to change\", longFormat: \"dddd, MMMM d, yyyy\",\n  },\n};\nfunction localeOf(code        )           {\n  const lang = String(code || \"fr\").toLowerCase().split(/[-_]/)[0];\n  if (lang === \"fr\") return FR;\n  if (lang === \"en\") return EN;\n  return fail(\"Langue non prise en charge : « \" + code + \" ». Langues disponibles : fr (fr-FR) et en (en-US).\");\n}\n\n// ───────────────────────────── calcul de dates (jours civils) ─────────────────────────────\nconst MIN_YEAR = 1000, MAX_YEAR = 9999;\nconst pad = (n        , w = 2)         => String(Math.abs(Math.trunc(n))).padStart(w, \"0\");\nconst norm = (s        )         => String(s ?? \"\").normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g, \"\").toLowerCase().trim();\nconst esc = (v         )         => String(v ?? \"\").replace(/[&<>\"']/g, (c) => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\", \"'\": \"&#39;\" }[c]          ));\nconst cap = (s        )         => s.charAt(0).toUpperCase() + s.slice(1);\n\nconst toIso = (y        , m        , d        )         => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;\nfunction daysInMonth(y        , m        )         {\n  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;\n  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];\n}\n/** « AAAA-MM-JJ » → { y, m (1-12), d }, ou null si le texte n'est pas une date réelle. */\nfunction parseIso(s        )             {\n  const mt = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(s ?? \"\"));\n  if (!mt) return null;\n  const y = Number(mt[1]), m = Number(mt[2]), d = Number(mt[3]);\n  if (y < MIN_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;\n  return { y, m, d };\n}\n/** Numéro de jour depuis le 1970-01-01 (algorithme des jours civils). */\nfunction dayNumber(y        , m        , d        )         {\n  const yy = m <= 2 ? y - 1 : y;\n  const era = Math.floor(yy / 400), yoe = yy - era * 400;\n  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;\n  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;\n  return era * 146097 + doe - 719468;\n}\nfunction fromDayNumber(z0        )      {\n  const z = z0 + 719468;\n  const era = Math.floor(z / 146097), doe = z - era * 146097;\n  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);\n  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));\n  const mp = Math.floor((5 * doy + 2) / 153);\n  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;\n  const m = mp < 10 ? mp + 3 : mp - 9;\n  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };\n}\nconst numOf = (iso        )         => { const p = parseIso(iso); return p ? dayNumber(p.y, p.m, p.d) : NaN; };\nconst isoOfNum = (n        )         => { const p = fromDayNumber(n); return toIso(p.y, p.m, p.d); };\n/** 0 = dimanche … 6 = samedi. */\nfunction weekdayOf(iso        )         { return (((numOf(iso) % 7) + 7 + 4) % 7); }\nfunction addDays(iso        , n        )         { return isoOfNum(numOf(iso) + Math.trunc(n)); }\nfunction addMonths(iso        , n        )         {\n  const p = parseIso(iso); if (!p) return iso;\n  const total = p.y * 12 + (p.m - 1) + Math.trunc(n);\n  const y = Math.floor(total / 12), m = total - y * 12 + 1;\n  return toIso(y, m, Math.min(p.d, daysInMonth(y, m)));\n}\nconst diffDays = (a        , b        )         => numOf(b) - numOf(a);\nfunction startOfWeek(iso        , firstDay        )         { return addDays(iso, -((weekdayOf(iso) - firstDay + 7) % 7)); }\n/** Numéro de semaine ISO 8601. */\nfunction isoWeekOf(iso        )         {\n  const z = numOf(iso), wd = (weekdayOf(iso) + 6) % 7;\n  const thursday = z - wd + 3, ty = fromDayNumber(thursday).y;\n  return Math.floor((thursday - dayNumber(ty, 1, 1)) / 7) + 1;\n}\n/** Mois entiers écoulés entre deux dates (a ≤ b). */\nfunction wholeMonths(a        , b        )         {\n  const pa = parseIso(a) , pb = parseIso(b) ;\n  let n = (pb.y - pa.y) * 12 + (pb.m - pa.m);\n  if (pb.d < pa.d) n--;\n  return Math.max(0, n);\n}\n\n// ───────────────────────────── formats et lecture de texte ─────────────────────────────\nconst FORMAT_PRESETS                         = { court: \"\", short: \"\", moyen: \"d MMM yyyy\", medium: \"d MMM yyyy\", iso: \"yyyy-MM-dd\" };\n/** Accepte les jetons français JJ/AAAA (« JJ/MM/AAAA ») et les mots court, moyen, long, iso. */\nfunction resolveFormat(spec        , loc          )         {\n  const raw = String(spec ?? \"\").trim();\n  if (!raw) return loc.defaultFormat;\n  const key = norm(raw);\n  if (key === \"long\") return loc.ui.longFormat;\n  if (key in FORMAT_PRESETS) return FORMAT_PRESETS[key] || loc.defaultFormat;\n  const f = raw.replace(/AAAA/g, \"yyyy\").replace(/AA/g, \"yy\").replace(/JJJJ/g, \"dddd\").replace(/JJJ/g, \"ddd\").replace(/JJ/g, \"dd\");\n  if (f.length > 60) fail(\"Format de date trop long (60 caractères au plus).\");\n  if (!/yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/.test(f.replace(/\\[[^\\]]*\\]/g, \"\"))) fail(\"Format de date inconnu : « \" + raw + \" ». Exemples : JJ/MM/AAAA, yyyy-MM-dd, d MMMM yyyy, long.\");\n  return f;\n}\nfunction formatDate(iso        , format        , loc           = FR)         {\n  const p = parseIso(iso); if (!p) return \"\";\n  const wd = weekdayOf(iso);\n  return format.replace(/\\[([^\\]]*)\\]|yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/g, (tok        , lit                    ) => {\n    if (lit !== undefined) return lit;\n    switch (tok) {\n      case \"yyyy\": return pad(p.y, 4);\n      case \"yy\": return pad(p.y % 100);\n      case \"MMMM\": return loc.months[p.m - 1];\n      case \"MMM\": return loc.monthsShort[p.m - 1];\n      case \"MM\": return pad(p.m);\n      case \"M\": return String(p.m);\n      case \"dddd\": return loc.days[wd];\n      case \"ddd\": return loc.daysShort[wd];\n      case \"dd\": return pad(p.d);\n      case \"d\": return String(p.d);\n      default: return tok;\n    }\n  });\n}\nconst monthIndexByName = (name        )         => {\n  const n = norm(name).replace(/\\.$/, \"\");\n  for (const loc of [FR, EN]) {\n    const full = loc.months.findIndex((x) => norm(x) === n);\n    if (full >= 0) return full + 1;\n    const short = loc.monthsShort.findIndex((x) => norm(x).replace(/\\.$/, \"\") === n);\n    if (short >= 0) return short + 1;\n  }\n  return 0;\n};\nconst UNITS                                        = {\n  \"\": \"d\", j: \"d\", jour: \"d\", jours: \"d\", d: \"d\", day: \"d\", days: \"d\",\n  s: \"w\", sem: \"w\", semaine: \"w\", semaines: \"w\", w: \"w\", week: \"w\", weeks: \"w\",\n  m: \"m\", mois: \"m\", month: \"m\", months: \"m\",\n  a: \"y\", an: \"y\", ans: \"y\", annee: \"y\", annees: \"y\", y: \"y\", year: \"y\", years: \"y\",\n};\nfunction shiftBy(iso        , n        , unit                       )         {\n  return unit === \"d\" ? addDays(iso, n) : unit === \"w\" ? addDays(iso, n * 7) : unit === \"m\" ? addMonths(iso, n) : addMonths(iso, n * 12);\n}\n/**\n * Lit une date saisie ou écrite dans un script : 2026-12-25, 25/12/2026 (ou 12/25/2026 en anglais), « 25 décembre 2026 », « vendredi 25 décembre 2026 »,\n * « December 25, 2026 », aujourd'hui, demain, hier, +7, -3 jours, +2 semaines, +1 mois. Retourne l'ISO, ou « » pour un texte vide.\n */\nfunction parseDateText(text        , today        , loc           = FR)         {\n  const raw = String(text ?? \"\").trim();\n  if (!raw) return \"\";\n  const w = norm(raw).replace(/’/g, \"'\");\n  const bad = ()        => fail(`« ${raw} » n'est pas une date valide.`);\n  const make = (y        , m        , d        )         => {\n    if (y < 100) y += y < 70 ? 2000 : 1900;\n    if (y < MIN_YEAR || y > MAX_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) bad();\n    return toIso(y, m, d);\n  };\n  if ([\"aujourdhui\", \"aujourd'hui\", \"today\", \"maintenant\", \"now\"].includes(w)) return today;\n  if ([\"demain\", \"tomorrow\"].includes(w)) return addDays(today, 1);\n  if ([\"hier\", \"yesterday\"].includes(w)) return addDays(today, -1);\n  let m = /^([+-]\\d{1,5})\\s*([a-z]*)$/.exec(w);\n  if (m) {\n    const unit = UNITS[m[2]];\n    if (!unit) return fail(`Unité inconnue dans « ${raw} » : jours, semaines, mois ou années.`);\n    const out = shiftBy(today, Number(m[1]), unit);\n    return parseIso(out) ? out : bad();\n  }\n  if ((m = /^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})$/.exec(w))) return make(Number(m[1]), Number(m[2]), Number(m[3]));\n  if ((m = /^(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})$/.exec(w))) {\n    const a = Number(m[1]), b = Number(m[3]), y = Number(m[4]);\n    return loc.code === \"en\" && m[2] === \"/\" ? make(y, a, b) : make(y, b, a);\n  }\n  if ((m = /^(?:[a-z.]+\\s+)?(\\d{1,2})(?:er)?\\s+([a-z.]+)\\s+(\\d{4})$/.exec(w))) { const mo = monthIndexByName(m[2]); if (mo) return make(Number(m[3]), mo, Number(m[1])); }\n  if ((m = /^(?:[a-z.]+,?\\s+)?([a-z.]+)\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})$/.exec(w))) { const mo = monthIndexByName(m[1]); if (mo) return make(Number(m[3]), mo, Number(m[2])); }\n  return fail(`Date non reconnue : « ${raw} ». Écrivez 25/12/2026, 2026-12-25, « 25 décembre 2026 », « aujourd'hui », « demain » ou « +7 » (jours).`);\n}\nconst WEEKDAY_WORDS                         = {};\n[FR, EN].forEach((l) => l.days.forEach((name, i) => { WEEKDAY_WORDS[norm(name)] = i; WEEKDAY_WORDS[norm(name).slice(0, 3)] = i; }));\n/** « samedi, dimanche », « sam,dim », « 0,6 », « weekend » → [0, 6]. */\nfunction parseWeekdays(text        )           {\n  const out = new Set        ();\n  for (const part of String(text ?? \"\").split(/[\\s,;]+/).map(norm).filter(Boolean)) {\n    if ([\"aucun\", \"aucune\", \"none\", \"non\"].includes(part)) continue;\n    if ([\"weekend\", \"week-end\", \"we\"].includes(part)) { out.add(0); out.add(6); continue; }\n    if (/^[0-6]$/.test(part)) { out.add(Number(part)); continue; }\n    const d = WEEKDAY_WORDS[part] ?? WEEKDAY_WORDS[part.replace(/\\.$/, \"\")];\n    if (d === undefined) return fail(`Jour de la semaine inconnu : « ${part} ». Écrivez lundi, mardi… ou des numéros 0 (dimanche) à 6 (samedi), ou weekend.`);\n    out.add(d);\n  }\n  return [...out].sort((a, b) => a - b);\n}\nconst COLORS                         = {\n  vert: \"#16a34a\", green: \"#16a34a\", rouge: \"#dc2626\", red: \"#dc2626\", bleu: \"#2563eb\", blue: \"#2563eb\", orange: \"#ea580c\", violet: \"#7c3aed\", purple: \"#7c3aed\",\n  gris: \"#667085\", gray: \"#667085\", grey: \"#667085\", jaune: \"#ca8a04\", yellow: \"#ca8a04\", rose: \"#db2777\", pink: \"#db2777\",\n};\nfunction parseColor(text        )         {\n  const t = String(text ?? \"\").trim();\n  if (!t) return \"\";\n  if (/^#[0-9a-f]{6}$/i.test(t)) return t.toLowerCase();\n  if (/^#[0-9a-f]{3}$/i.test(t)) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`.toLowerCase();\n  return COLORS[norm(t)] ?? fail(`Couleur inconnue : « ${t} ». Écrivez #2563eb ou vert, rouge, bleu, orange, violet, gris, jaune, rose.`);\n}\nconst FLAG_TRUE = [\"vrai\", \"oui\", \"true\", \"1\", \"on\", \"actif\", \"yes\"], FLAG_FALSE = [\"faux\", \"non\", \"false\", \"0\", \"off\", \"inactif\", \"no\"];\nconst flag = (v        , label        )          => {\n  const w = norm(v);\n  if (FLAG_TRUE.includes(w)) return true;\n  if (FLAG_FALSE.includes(w)) return false;\n  return fail(`${label} : écrivez vrai ou faux.`);\n};\nconst STYLE_WORDS                          = {\n  popup: \"popup\", deroulant: \"popup\", champ: \"popup\", liste: \"popup\", dropdown: \"popup\",\n  inline: \"inline\", calendrier: \"inline\", integre: \"inline\", grille: \"inline\",\n  strip: \"strip\", bande: \"strip\", semaine: \"strip\", week: \"strip\",\n  wheel: \"wheel\", molette: \"wheel\", molettes: \"wheel\", rouleau: \"wheel\",\n  fields: \"fields\", listes: \"fields\", champs: \"fields\", selects: \"fields\", segments: \"fields\",\n};\nconst parseStyle = (v        )          => STYLE_WORDS[norm(v)] ?? fail(`Style inconnu : « ${v} ». Styles : deroulant, calendrier, bande, molette, listes.`);\nconst parseDensity = (v        )            => ({ compact: \"compact\", compacte: \"compact\", normal: \"normal\", normale: \"normal\", comfortable: \"comfortable\", confortable: \"comfortable\", aeree: \"comfortable\" }                             )[norm(v)] ?? fail(\"Densité attendue : compacte, normale ou aérée.\");\n\n// ───────────────────────────── le sélecteur ─────────────────────────────\n                                                                                     \nconst todayLocal = ()         => { const n = new Date(); return toIso(n.getFullYear(), n.getMonth() + 1, n.getDate()); };\nconst MAX_LIST = 4000;\n\nclass DatePicker {\n  options           ;\n  /** Date choisie (mode simple) ou début de plage ; « » si aucune. */\n  start = \"\";\n  /** Fin de plage (mode plage) ; « » tant que la deuxième date n'est pas choisie. */\n  end = \"\";\n  viewY        ;\n  viewM        ;\n  viewMode         = \"days\";\n  open = false;\n  focusIso = \"\";\n  stripStart = \"\";\n  notice = \"\";\n  marks = new Map                ();\n  disabledDates = new Set        ();\n  /** Parties saisies pour les styles « molette » et « listes » (0 = non choisie). */\n  parts = { d: 0, m: 0, y: 0 };\n          clock              ;\n          formatAuto = true;\n          firstDayAuto = true;\n\n  constructor(init                     = {}, today               ) {\n    this.clock = today ?? todayLocal;\n    const loc = localeOf(init.locale ?? \"fr-FR\");\n    this.options = {\n      style: \"popup\", mode: \"single\", locale: init.locale ?? \"fr-FR\", format: loc.defaultFormat, firstDay: loc.firstDay, weekNumbers: false, todayButton: true, clearButton: true,\n      shortcuts: false, readOnly: false, placeholder: \"\", accent: \"#2563eb\", density: \"normal\", min: \"\", max: \"\", yearMin: 0, yearMax: 0, stripDays: 7, disabledWeekdays: [],\n    };\n    for (const [k, v] of Object.entries(init)) if (v !== undefined && k in this.options) (this.options                                      )[k] = v;\n    if (init.format !== undefined && init.format !== \"\") this.formatAuto = false;\n    if (init.firstDay !== undefined) this.firstDayAuto = false;\n    if (!(DP_STYLES                     ).includes(this.options.style)) this.options.style = \"popup\";\n    const t = parseIso(this.today) ?? { y: 2026, m: 1, d: 1 };\n    this.viewY = t.y; this.viewM = t.m;\n    this.focusIso = this.today;\n    this.ensureStrip(this.today);\n  }\n\n  get today()         { return this.clock(); }\n  get loc()           { return localeOf(this.options.locale); }\n  get isRange()          { return this.options.mode === \"range\" && (this.options.style === \"popup\" || this.options.style === \"inline\" || this.options.style === \"strip\"); }\n  /** Années proposées par les styles « molette » et « listes ». */\n  yearRange()                               {\n    const t = parseIso(this.today) .y, o = this.options;\n    let from = o.yearMin || t - 100, to = o.yearMax || t + 20;\n    const mn = parseIso(o.min), mx = parseIso(o.max);\n    if (mn) from = Math.max(from, mn.y);\n    if (mx) to = Math.min(to, mx.y);\n    return from > to ? { from: to, to: from } : { from, to };\n  }\n\n  // ── valeurs ──\n  /** Lit une date (texte libre) et retourne l'ISO ; « » pour un texte vide. */\n  normalize(text        )         { return parseDateText(text, this.today, this.loc); }\n  format(iso        , format         )         { return formatDate(iso, format === undefined ? this.options.format : resolveFormat(format, this.loc), this.loc); }\n  long(iso        )         { return formatDate(iso, this.loc.ui.longFormat, this.loc); }\n  /** Raison pour laquelle une date n'est pas choisissable, ou « » si elle l'est. */\n  unavailableReason(iso        )         {\n    const o = this.options;\n    if (o.min && iso < o.min) return `avant le ${this.format(o.min)}`;\n    if (o.max && iso > o.max) return `après le ${this.format(o.max)}`;\n    if (o.disabledWeekdays.includes(weekdayOf(iso))) return `un ${this.loc.days[weekdayOf(iso)]} n'est pas disponible`;\n    if (this.disabledDates.has(iso)) return \"jour désactivé\";\n    return \"\";\n  }\n  isDisabled(iso        )          { return this.unavailableReason(iso) !== \"\"; }\n          requireAvailable(iso        )       {\n    const why = this.unavailableReason(iso);\n    if (why) fail(`La date ${this.format(iso)} n'est pas disponible (${why}).`);\n  }\n          touch(iso        )       {\n    const p = parseIso(iso); if (!p) return;\n    this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.ensureStrip(iso); this.syncParts();\n  }\n          syncParts()       {\n    const p = parseIso(this.start);\n    if (p) this.parts = { d: p.d, m: p.m, y: p.y };\n    else if (!this.start && this.parts.d && this.parts.m && this.parts.y) this.parts = { d: 0, m: 0, y: 0 };\n  }\n          ensureStrip(iso        )       {\n    const n = this.options.stripDays, a = this.stripStart;\n    if (!a || diffDays(a, iso) < 0 || diffDays(a, iso) >= n) this.stripStart = n === 7 ? startOfWeek(iso, this.options.firstDay) : addDays(iso, -Math.floor(n / 2));\n  }\n  /** Date seule (mode simple) ou début de plage. Un texte vide efface. */\n  set(text        )       {\n    const raw = String(text ?? \"\").trim();\n    if (!raw) { this.clear(); return; }\n    if (this.isRange && /\\s(?:\\/|→|-)\\s|;|\\.\\.\\./.test(raw)) {\n      const [a, b] = raw.split(/\\s+(?:\\/|→|-)\\s+|\\s*;\\s*|\\s*\\.\\.\\.\\s*/);\n      this.setRange(a ?? \"\", b ?? \"\");\n      return;\n    }\n    const iso = this.normalize(raw);\n    this.requireAvailable(iso);\n    this.start = iso; this.end = \"\"; this.notice = \"\"; this.touch(iso);\n  }\n  setRange(a        , b        )       {\n    const s = this.normalize(a), e = this.normalize(b);\n    if (!s) { this.clear(); return; }\n    this.requireAvailable(s);\n    if (e) {\n      if (e < s) fail(`La date de fin (${this.format(e)}) précède la date de début (${this.format(s)}).`);\n      this.requireAvailable(e);\n    }\n    this.start = s; this.end = e; this.notice = \"\"; this.touch(s);\n  }\n  clear()       { this.start = \"\"; this.end = \"\"; this.notice = \"\"; this.parts = { d: 0, m: 0, y: 0 }; }\n  get filled()          { return this.start !== \"\"; }\n  /** Valeur lue par le code : la date, ou « début / fin » en mode plage (« début » seul si la fin n'est pas choisie). */\n  valueText()         { return this.isRange && this.end ? `${this.start} / ${this.end}` : this.start; }\n  /** Écrit une valeur dans le même format que valueText (utilisé par « définir » sur le composant). */\n  setFromText(text        )       { this.set(text); }\n  state()                                      { return !this.start ? \"vide\" : this.isRange ? (this.end ? \"plage\" : \"debut\") : \"date\"; }\n  /** Texte du champ (style déroulant) et des résumés. */\n  display()         {\n    if (!this.start) return \"\";\n    if (!this.isRange) return this.format(this.start);\n    return this.end ? `${this.format(this.start)} – ${this.format(this.end)}` : `${this.format(this.start)} – …`;\n  }\n  summary()         {\n    const u = this.loc.ui;\n    if (!this.start) return u.none;\n    if (!this.isRange) return `${u.selection} : ${this.long(this.start)}`;\n    return this.end ? `${u.from} ${this.long(this.start)} ${u.to} ${this.long(this.end)}` : `${u.from} ${this.long(this.start)} — ${u.pickEnd}`;\n  }\n  rangeLength(unit        )         {\n    if (!this.start) return 0;\n    const e = this.end || (this.isRange ? \"\" : this.start);\n    if (!e) return 0;\n    const days = diffDays(this.start, e), u = norm(unit || \"jours\");\n    if ([\"jours\", \"jour\", \"days\", \"day\"].includes(u)) return days + 1;\n    if ([\"nuits\", \"nuit\", \"nights\", \"night\"].includes(u)) return days;\n    if ([\"semaines\", \"semaine\", \"weeks\", \"week\"].includes(u)) return Math.floor(days / 7);\n    if ([\"mois\", \"months\", \"month\"].includes(u)) return wholeMonths(this.start, e);\n    return fail(\"Unité attendue : jours, nuits, semaines ou mois.\");\n  }\n  /** Déplace la date (ou la plage entière) de n unités : jour, semaine, mois, annee. */\n  shift(n        , unit        )       {\n    if (!this.start) fail(\"Aucune date à déplacer : le sélecteur est vide.\");\n    const u = UNITS[norm(unit).replace(/s$/, \"\")] ?? UNITS[norm(unit)] ?? fail(\"Unité attendue : jour, semaine, mois ou annee.\");\n    const s = shiftBy(this.start, n, u), e = this.end ? shiftBy(this.end, n, u) : \"\";\n    this.requireAvailable(s); if (e) this.requireAvailable(e);\n    this.start = s; this.end = e; this.touch(s);\n  }\n  gotoMonth(iso        )       { const p = parseIso(iso) ?? fail(\"Date attendue.\"); this.viewY = p.y; this.viewM = p.m; this.focusIso = iso; this.viewMode = \"days\"; this.ensureStrip(iso); }\n\n  // ── limites, jours désactivés, repères ──\n  setLimits(min        , max        )       {\n    const a = this.normalize(min), b = this.normalize(max);\n    if (a && b && a > b) fail(\"La date minimale suit la date maximale.\");\n    this.options.min = a; this.options.max = b;\n    this.revalidate();\n  }\n  /** Jours de la semaine désactivés (« samedi, dimanche », « weekend », « aucun »). */\n  setDisabledWeekdays(text        )       { this.options.disabledWeekdays = parseWeekdays(text); this.revalidate(); }\n  /** Une date choisie qui n'est plus disponible après un changement de limites ou de jours désactivés est effacée (la valeur reste toujours valide). */\n          revalidate()       {\n    if (this.start && this.isDisabled(this.start)) this.clear();\n    else if (this.end && this.isDisabled(this.end)) this.end = \"\";\n  }\n  setDisabledDates(text        )       {\n    const set = new Set        ();\n    for (const item of String(text ?? \"\").split(/[\\n;,]+/).map((s) => s.trim()).filter(Boolean)) {\n      const range = /^(.+?)\\s*\\.\\.\\s*(.+)$/.exec(item);\n      if (range) {\n        const a = this.normalize(range[1]), b = this.normalize(range[2]);\n        if (b < a) fail(`Période inversée : « ${item} ».`);\n        if (diffDays(a, b) > MAX_LIST) fail(\"Période trop longue (10 ans au plus).\");\n        for (let d = a; d <= b; d = addDays(d, 1)) set.add(d);\n      } else set.add(this.normalize(item));\n      if (set.size > MAX_LIST) fail(\"Trop de dates désactivées (4 000 au plus).\");\n    }\n    this.disabledDates = set;\n    this.revalidate();\n  }\n  setMarks(text        )       {\n    this.marks.clear();\n    for (const line of String(text ?? \"\").split(\"\\n\").map((s) => s.trim()).filter(Boolean)) {\n      const [d, label = \"\", color = \"\"] = line.split(\"|\").map((s) => s.trim());\n      this.addMark(d, label, color);\n    }\n  }\n  addMark(dates        , label = \"\", color = \"\")       {\n    const c = parseColor(color);\n    for (const part of String(dates).split(/[;,]+/).map((s) => s.trim()).filter(Boolean)) {\n      const iso = this.normalize(part);\n      this.marks.set(iso, { label: label.slice(0, 80), color: c });\n      if (this.marks.size > MAX_LIST) fail(\"Trop de repères (4 000 au plus).\");\n    }\n  }\n\n  // ── options nommées (commande dp-option) ──\n  setOption(name        , value        )       {\n    const o = this.options, v = String(value ?? \"\");\n    switch (norm(name)) {\n      case \"format\": o.format = resolveFormat(v, this.loc); this.formatAuto = !v.trim(); break;\n      case \"langue\": case \"locale\": case \"language\": {\n        const loc = localeOf(v); o.locale = v;\n        if (this.formatAuto) o.format = loc.defaultFormat;\n        if (this.firstDayAuto) { o.firstDay = loc.firstDay; this.stripStart = startOfWeek(this.start || this.today, o.firstDay); }\n        break;\n      }\n      case \"premier-jour\": case \"first-day\": case \"firstday\": { const d = parseWeekdays(v); if (d.length !== 1) fail(\"Premier jour : un seul jour (lundi, dimanche, samedi…).\"); o.firstDay = d[0]; this.firstDayAuto = false; this.stripStart = startOfWeek(this.start || this.today, o.firstDay); break; }\n      case \"semaines\": case \"numeros-semaine\": case \"week-numbers\": o.weekNumbers = flag(v, \"Numéros de semaine\"); break;\n      case \"aujourdhui\": case \"bouton-aujourdhui\": case \"today-button\": o.todayButton = flag(v, \"Bouton Aujourd'hui\"); break;\n      case \"effacer\": case \"bouton-effacer\": case \"clear-button\": o.clearButton = flag(v, \"Bouton Effacer\"); break;\n      case \"raccourcis\": case \"shortcuts\": o.shortcuts = flag(v, \"Raccourcis\"); break;\n      case \"lecture-seule\": case \"readonly\": case \"read-only\": o.readOnly = flag(v, \"Lecture seule\"); if (o.readOnly) this.open = false; break;\n      case \"indice\": case \"placeholder\": o.placeholder = v.slice(0, 80); break;\n      case \"accent\": case \"couleur\": { const c = parseColor(v); if (!c) fail(\"Accent : écrivez une couleur (#2563eb ou bleu).\"); o.accent = c; break; }\n      case \"densite\": case \"density\": o.density = parseDensity(v); break;\n      case \"annee-min\": case \"year-min\": { const n = Number(v); if (!Number.isInteger(n) || n < MIN_YEAR || n > MAX_YEAR) fail(\"Année minimale : un nombre entre 1000 et 9999.\"); o.yearMin = n; break; }\n      case \"annee-max\": case \"year-max\": { const n = Number(v); if (!Number.isInteger(n) || n < MIN_YEAR || n > MAX_YEAR) fail(\"Année maximale : un nombre entre 1000 et 9999.\"); o.yearMax = n; break; }\n      case \"jours-bande\": case \"strip-days\": { const n = Number(v); if (!Number.isInteger(n) || n < 3 || n > 14) fail(\"Jours de la bande : un nombre entre 3 et 14.\"); o.stripDays = n; this.stripStart = \"\"; this.ensureStrip(this.start || this.today); break; }\n      default: return fail(`Option inconnue : « ${name} ». Options : format, langue, premier-jour, semaines, aujourdhui, effacer, raccourcis, lecture-seule, indice, accent, densite, annee-min, annee-max, jours-bande.`);\n    }\n  }\n  setStyle(style         )       {\n    this.options.style = style; this.open = false; this.viewMode = \"days\";\n    if (!this.isRange && this.end) this.end = \"\";\n    this.ensureStrip(this.start || this.today); this.syncParts();\n  }\n  setMode(mode        )       {\n    this.options.mode = mode;\n    if (mode === \"single\") this.end = \"\";\n    this.notice = \"\";\n  }\n\n  // ── sélection par l'utilisateur ──\n  /** Choisit un jour. Retourne vrai quand la sélection est complète (plage : arrivée et départ choisis). */\n  pick(iso        )          {\n    const why = this.unavailableReason(iso);\n    if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }\n    this.notice = \"\";\n    let complete         ;\n    if (this.isRange) {\n      if (!this.start || this.end) { this.start = iso; this.end = \"\"; complete = false; }\n      else if (iso < this.start) { this.start = iso; complete = false; }\n      else { this.end = iso; complete = true; }\n    } else { this.start = iso; this.end = \"\"; complete = true; }\n    this.touch(iso);\n    if (complete && this.options.style === \"popup\") this.open = false;\n    return complete;\n  }\n  /** Date voulue par un raccourci (aujourd'hui, demain…) : { start, end }. */\n          shortcutRange(id        )                           {\n    const t = this.today;\n    switch (id) {\n      case \"today\": return { s: t, e: t };\n      case \"tomorrow\": return { s: addDays(t, 1), e: addDays(t, 1) };\n      case \"week\": return { s: addDays(t, 7), e: addDays(t, 7) };\n      case \"last7\": return { s: addDays(t, -6), e: t };\n      case \"last30\": return { s: addDays(t, -29), e: t };\n      case \"thismonth\": { const p = parseIso(t) ; return { s: toIso(p.y, p.m, 1), e: toIso(p.y, p.m, daysInMonth(p.y, p.m)) }; }\n      default: return fail(`Raccourci inconnu : « ${id} ».`);\n    }\n  }\n  shortcut(id        )          {\n    const { s, e } = this.shortcutRange(id);\n    if (this.isRange) {\n      for (const d of [s, e]) { const why = this.unavailableReason(d); if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; } }\n      this.start = s; this.end = e; this.notice = \"\"; this.touch(s);\n      if (this.options.style === \"popup\") this.open = false;\n      return true;\n    }\n    return this.pick(s);\n  }\n  navigate(delta        )       {\n    if (this.viewMode === \"years\") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + 12 * delta)); return; }\n    if (this.viewMode === \"months\") { this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, this.viewY + delta)); return; }\n    const total = this.viewY * 12 + (this.viewM - 1) + delta;\n    this.viewY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, Math.floor(total / 12))); this.viewM = total - Math.floor(total / 12) * 12 + 1;\n    if (this.viewY === MAX_YEAR && this.viewM > 12) this.viewM = 12;\n  }\n  stripShift(delta        )       { this.stripStart = addDays(this.stripStart, delta * this.options.stripDays); }\n  /** Navigation au clavier dans une grille de jours : flèches, Début/Fin, PageHaut/PageBas (Maj : année). Retourne vrai si la touche est gérée. */\n  keyNav(key        , shift = false)          {\n    const base = this.focusIso || this.start || this.today;\n    let next        ;\n    switch (key) {\n      case \"ArrowLeft\": next = addDays(base, -1); break;\n      case \"ArrowRight\": next = addDays(base, 1); break;\n      case \"ArrowUp\": next = addDays(base, -7); break;\n      case \"ArrowDown\": next = addDays(base, 7); break;\n      case \"PageUp\": next = addMonths(base, shift ? -12 : -1); break;\n      case \"PageDown\": next = addMonths(base, shift ? 12 : 1); break;\n      case \"Home\": next = startOfWeek(base, this.options.firstDay); break;\n      case \"End\": next = addDays(startOfWeek(base, this.options.firstDay), 6); break;\n      default: return false;\n    }\n    if (!parseIso(next)) return true;\n    const p = parseIso(next) ;\n    this.focusIso = next; this.viewY = p.y; this.viewM = p.m; this.viewMode = \"days\"; this.ensureStrip(next);\n    return true;\n  }\n\n  // ── styles « molette » et « listes » ──\n  /** Nombre de jours du mois courant des parties (31 si le mois n'est pas encore choisi). */\n  partDays()         { return this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : this.parts.m ? daysInMonth(2024, this.parts.m) : 31; }\n  /** Vrai si choisir « n » pour cette partie donnerait une date indisponible. */\n  partDisabled(part        , n        )          {\n    const p = { ...this.parts };\n    if (part === \"day\") p.d = n; else if (part === \"month\") p.m = n; else p.y = n;\n    if (!(p.d && p.m && p.y)) return false;\n    return this.isDisabled(toIso(p.y, p.m, Math.min(p.d, daysInMonth(p.y, p.m))));\n  }\n  /** Change une partie. `fill` (molette) complète les autres parties avec aujourd'hui ; sans lui (listes), la date reste vide tant que les trois parties ne sont pas choisies. */\n  setPart(part        , n        , fill = false)          {\n    const before = this.start;\n    const next = { ...this.parts };\n    if (fill && !(next.d && next.m && next.y)) { const b = parseIso(this.start || this.today) ; if (!next.d) next.d = b.d; if (!next.m) next.m = b.m; if (!next.y) next.y = b.y; }\n    if (part === \"day\") next.d = n; else if (part === \"month\") next.m = n; else next.y = n;\n    if (next.d && next.m && next.y) {\n      const d = Math.min(next.d, daysInMonth(next.y, next.m)), iso = toIso(next.y, next.m, d);\n      const why = this.unavailableReason(iso);\n      if (why) { this.notice = `${this.loc.ui.unavailable} (${why}).`; return false; }\n      this.notice = \"\"; this.start = iso; this.end = \"\"; this.parts = { d, m: next.m, y: next.y }; this.touch(iso);\n    } else { this.parts = next; this.start = \"\"; this.end = \"\"; this.notice = \"\"; }\n    return this.start !== before;\n  }\n  wheelStep(part        , delta        )          {\n    const base = parseIso(this.start || this.today) , yr = this.yearRange();\n    const cur = this.parts[part === \"day\" ? \"d\" : part === \"month\" ? \"m\" : \"y\"] || (part === \"day\" ? base.d : part === \"month\" ? base.m : base.y);\n    const lim = part === \"day\" ? [1, this.parts.m && this.parts.y ? daysInMonth(this.parts.y, this.parts.m) : daysInMonth(base.y, base.m)] : part === \"month\" ? [1, 12] : [yr.from, yr.to];\n    return this.setPart(part, Math.min(lim[1], Math.max(lim[0], cur + delta)), true);\n  }\n\n  // ── événements de l'interface ──\n          signature()         { return JSON.stringify([this.start, this.end, this.viewY, this.viewM, this.viewMode, this.open, this.focusIso, this.stripStart, this.notice, this.parts]); }\n  /** Point d'entrée unique des interactions (attributs data-dp-act / data-dp-val du HTML rendu). */\n  act(action        , val = \"\")              {\n    const before = this.signature(), valueBefore = `${this.start}|${this.end}`;\n    const o = this.options;\n    const viewOnly = [\"prev\", \"next\", \"title\", \"month\", \"year\", \"strip-prev\", \"strip-next\"];\n    if (o.readOnly && !viewOnly.includes(action)) return { handled: false, changed: false, repaint: false };\n    let changed = false;\n    try {\n      switch (action) {\n        case \"toggle\": this.open = !this.open; if (this.open) { this.viewMode = \"days\"; this.touch(this.start || this.today); } break;\n        case \"open\": if (!this.open) { this.open = true; this.viewMode = \"days\"; this.touch(this.start || this.today); } break;\n        case \"close\": this.open = false; this.viewMode = \"days\"; break;\n        case \"day\": { if (!parseIso(val)) break; changed = this.pick(val); break; }\n        case \"prev\": this.navigate(-1); break;\n        case \"next\": this.navigate(1); break;\n        case \"strip-prev\": this.stripShift(-1); break;\n        case \"strip-next\": this.stripShift(1); break;\n        case \"title\": this.viewMode = this.viewMode === \"days\" ? \"months\" : this.viewMode === \"months\" ? \"years\" : \"days\"; break;\n        case \"month\": { const n = Number(val); if (n >= 1 && n <= 12) { this.viewM = n; this.viewMode = \"days\"; } break; }\n        case \"year\": { const n = Number(val); if (n >= MIN_YEAR && n <= MAX_YEAR) { this.viewY = n; this.viewMode = \"months\"; } break; }\n        case \"today\": changed = this.pick(this.today); break;\n        case \"clear\": changed = this.start !== \"\"; this.clear(); if (o.style === \"popup\") this.open = false; break;\n        case \"shortcut\": changed = this.shortcut(val); break;\n        case \"wheel\": { const [part, d] = val.split(\":\"); if (part === \"day\" || part === \"month\" || part === \"year\") changed = this.wheelStep(part, Number(d) || 0); break; }\n        case \"part\": {\n          const [part, n] = val.split(\":\");\n          if (part === \"day\" || part === \"month\" || part === \"year\") changed = this.setPart(part, Number(n) || 0, o.style === \"wheel\");\n          break;\n        }\n        case \"input\": {\n          const text = String(val ?? \"\").trim();\n          if (!text) { changed = this.start !== \"\"; this.clear(); break; }\n          const prev = this.valueText();\n          try { this.set(text); changed = this.valueText() !== prev; } catch (error) { if (error instanceof DatePickerError) this.notice = error.message; else throw error; }\n          break;\n        }\n        default: return { handled: false, changed: false, repaint: false };\n      }\n    } catch (error) { if (error instanceof DatePickerError) this.notice = error.message; else throw error; }\n    // « changed » : la sélection (début ou fin) a changé. En mode plage l'événement a donc lieu au choix de l'arrivée puis au choix du départ ; dp-etat donne debut ou plage.\n    changed = `${this.start}|${this.end}` !== valueBefore;\n    return { handled: true, changed, repaint: this.signature() !== before };\n  }\n}\n\n// ───────────────────────────── construction depuis les propriétés d'un composant ─────────────────────────────\n                          \n                                                                                                                                                                 \n                                                                                                                                                                    \n                                                                                                                                                        \n \n/** Construit un sélecteur depuis les propriétés du composant (Studio) ou de sa configuration (site web). Une configuration invalide est signalée par `notice`. */\nfunction datePickerFromProps(w         , today               )             {\n  const style          = (DP_STYLES                     ).includes(w.dpStyle ?? \"\") ? (w.dpStyle           ) : \"popup\";\n  let locale = w.dpLocale?.trim() ?? \"\", localeError = \"\";\n  if (locale) { try { localeOf(locale); } catch (error) { if (!(error instanceof DatePickerError)) throw error; localeError = error.message; locale = \"\"; } }\n  const p = new DatePicker({\n    style, mode: w.dpMode === \"range\" ? \"range\" : \"single\",\n    ...(locale ? { locale } : {}),\n    weekNumbers: w.dpWeekNumbers === true, todayButton: w.dpTodayButton !== false, clearButton: w.dpClearButton !== false, shortcuts: w.dpShortcuts === true, readOnly: w.dpReadOnly === true,\n    placeholder: (w.dpPlaceholder ?? \"\").slice(0, 80),\n    ...(w.dpFirstDay !== undefined && Number.isInteger(w.dpFirstDay) && w.dpFirstDay >= 0 && w.dpFirstDay <= 6 ? { firstDay: w.dpFirstDay } : {}),\n    ...(w.dpYearMin ? { yearMin: w.dpYearMin } : {}), ...(w.dpYearMax ? { yearMax: w.dpYearMax } : {}),\n    ...(w.dpStripDays && w.dpStripDays >= 3 && w.dpStripDays <= 14 ? { stripDays: Math.round(w.dpStripDays) } : {}),\n  }, today);\n  if (localeError) p.notice = localeError;\n  try {\n    if (w.dpFormat?.trim()) p.setOption(\"format\", w.dpFormat);\n    if (w.dpAccent && /^#[0-9a-f]{6}$/i.test(w.dpAccent)) p.options.accent = w.dpAccent.toLowerCase();\n    if (w.dpDensity) p.setOption(\"densite\", w.dpDensity);\n    if (w.dpMin?.trim() || w.dpMax?.trim()) p.setLimits(w.dpMin ?? \"\", w.dpMax ?? \"\");\n    if (w.dpDisabledDays?.trim()) p.options.disabledWeekdays = parseWeekdays(w.dpDisabledDays);\n    if (w.dpDisabledDates?.trim()) p.setDisabledDates(w.dpDisabledDates);\n    if (w.dpMarks?.trim()) p.setMarks(w.dpMarks);\n    if (w.dpValue?.trim()) { if (w.dpMode === \"range\" && w.dpEnd?.trim()) p.setRange(w.dpValue, w.dpEnd); else p.set(w.dpValue); }\n  } catch (error) { if (error instanceof DatePickerError) p.notice = error.message; else throw error; }\n  return p;\n}\n\n// ───────────────────────────── opérations des commandes « dp-* » ─────────────────────────────\n/**\n * Exécute une opération de commande et retourne la valeur lue (le cas échéant). `args` : arguments déjà résolus, sans le composant ni le résultat.\n * Les opérations qui lisent ne modifient jamais le sélecteur ; une erreur de données lève DatePickerError sans modification partielle.\n */\nfunction runDatePickerOp(p            , op        , args          )                {\n  const need = (n        )       => { if (args.length < n) fail(`Il manque ${n - args.length} argument${n - args.length > 1 ? \"s\" : \"\"} pour cette commande.`); };\n  const fmt = (iso        , f         )         => {\n    if (!iso) return \"\";\n    const spec = f === undefined || f === \"\" ? \"yyyy-MM-dd\" : f;\n    return norm(spec) === \"affiche\" || norm(spec) === \"display\" ? p.format(iso) : formatDate(iso, resolveFormat(spec, p.loc), p.loc);\n  };\n  switch (op) {\n    case \"style\": need(1); p.setStyle(parseStyle(args[0])); return;\n    case \"mode\": {\n      need(1); const m = norm(args[0]);\n      if ([\"simple\", \"single\", \"date\", \"un\"].includes(m)) p.setMode(\"single\");\n      else if ([\"plage\", \"range\", \"periode\", \"intervalle\"].includes(m)) { if (p.options.style === \"wheel\" || p.options.style === \"fields\") fail(\"Le mode plage n'existe pas pour les styles molette et listes : utilisez deroulant, calendrier ou bande.\"); p.setMode(\"range\"); }\n      else fail(\"Mode attendu : simple ou plage.\");\n      return;\n    }\n    case \"option\": need(2); p.setOption(args[0], args[1]); return;\n    case \"limits\": need(2); p.setLimits(args[0], args[1]); return;\n    case \"weekdays-off\": p.setDisabledWeekdays(args[0] ?? \"\"); return;\n    case \"dates-off\": p.setDisabledDates(args[0] ?? \"\"); return;\n    case \"mark\": need(1); p.addMark(args[0], args[1] ?? \"\", args[2] ?? \"\"); return;\n    case \"marks-clear\": p.marks.clear(); return;\n    case \"set\": need(1); p.set(args[0]); return;\n    case \"clear\": p.clear(); return;\n    case \"get\": {\n      if (!p.start) return \"\";\n      const f = args[0];\n      return (p.isRange && p.end ? `${fmt(p.start, f)} / ${fmt(p.end, f)}` : fmt(p.start, f));\n    }\n    case \"range-set\": need(2); if (!p.isRange) fail(\"Le sélecteur n'est pas en mode plage : écrivez d'abord dp-mode \\\"Nom\\\" plage (styles déroulant, calendrier ou bande).\"); p.setRange(args[0], args[1]); return;\n    case \"start\": return fmt(p.start, args[0]);\n    case \"end\": return fmt(p.end || (p.isRange ? \"\" : p.start), args[0]);\n    case \"duration\": return String(p.rangeLength(args[0] ?? \"jours\"));\n    case \"today\": { const t = p.today; p.set(t); return; }\n    case \"shift\": { need(1); const n = Number(String(args[0]).replace(\",\", \".\")); if (!Number.isInteger(n)) fail(\"Le nombre d'unités doit être un entier.\"); p.shift(n, args[1] ?? \"jour\"); return; }\n    case \"goto\": need(1); p.gotoMonth(p.normalize(args[0])); return;\n    case \"open\": if (p.options.style === \"popup\" && !p.options.readOnly) { p.open = true; p.viewMode = \"days\"; } return;\n    case \"close\": p.open = false; return;\n    case \"filled\": return p.filled ? \"oui\" : \"non\";\n    case \"weekday\": {\n      if (!p.start) return \"\";\n      const wd = weekdayOf(p.start), kind = norm(args[0] ?? \"long\");\n      if (kind === \"numero\" || kind === \"number\") return String(wd);\n      if (kind === \"iso\") return String(wd === 0 ? 7 : wd);\n      return kind === \"court\" || kind === \"short\" ? p.loc.daysShort[wd] : p.loc.days[wd];\n    }\n    case \"state\": return p.state();\n    case \"week\": return p.start ? String(isoWeekOf(p.start)) : \"\";\n    default: return fail(`Opération de sélecteur de date inconnue : ${op}.`);\n  }\n}\n\n// ───────────────────────────── rendu HTML ─────────────────────────────\n                                  \n                                                     \n             \n                                            \n                 \n                        \n                 \n \nconst ICON_CAL = `<svg class=\"dp2-ico\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M7 2.5v3M17 2.5v3M3.5 9.5h17M5 4.5h14A1.5 1.5 0 0 1 20.5 6v13a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>`;\nconst navBtn = (act        , glyph        , label        , disabled = false)         =>\n  `<button type=\"button\" class=\"dp2-nav\" data-dp-act=\"${act}\" aria-label=\"${esc(label)}\" title=\"${esc(label)}\"${disabled ? \" disabled\" : \"\"}>${glyph}</button>`;\n\nfunction monthOutOfLimits(p            , y        , m        )          {\n  const first = toIso(y, m, 1), last = toIso(y, m, daysInMonth(y, m));\n  return Boolean((p.options.max && first > p.options.max) || (p.options.min && last < p.options.min));\n}\nfunction dayCell(p            , iso        , tab        , view                                 )         {\n  const pi = parseIso(iso) , today = p.today === iso;\n  const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : iso === p.start;\n  const inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;\n  const off = p.isDisabled(iso), mark = p.marks.get(iso);\n  const cls = [\"dp2-day\", (isStart || isEnd) && \"is-selected\", p.isRange && isStart && \"is-start\", p.isRange && isEnd && p.end && \"is-end\", inRange && \"is-inrange\", today && \"is-today\", off && \"is-disabled\",\n    view && (pi.y !== view.y || pi.m !== view.m) && \"is-out\", mark && \"has-mark\"].filter(Boolean).join(\" \");\n  const label = `${p.long(iso)}${mark?.label ? `, ${mark.label}` : \"\"}`;\n  return `<button type=\"button\" class=\"${cls}\" role=\"gridcell\" data-dp-act=\"day\" data-dp-val=\"${iso}\" data-dp-day=\"${iso}\" tabindex=\"${iso === tab ? 0 : -1}\" aria-label=\"${esc(label)}\" aria-selected=\"${isStart || isEnd || Boolean(inRange)}\"${off ? ` aria-disabled=\"true\"` : \"\"}${today ? ` aria-current=\"date\"` : \"\"}${mark?.label ? ` title=\"${esc(mark.label)}\"` : \"\"}><span class=\"dp2-num\">${pi.d}</span>${mark ? `<i class=\"dp2-dot\"${mark.color ? ` style=\"background:${mark.color}\"` : \"\"} aria-hidden=\"true\"></i>` : \"\"}</button>`;\n}\nfunction daysGrid(p            )         {\n  const o = p.options, L = p.loc, first = toIso(p.viewY, p.viewM, 1), start = startOfWeek(first, o.firstDay);\n  const inGrid = (iso        )          => diffDays(start, iso) >= 0 && diffDays(start, iso) < 42;\n  const tab = inGrid(p.focusIso) && parseIso(p.focusIso) .m === p.viewM ? p.focusIso : first;\n  let head = o.weekNumbers ? `<span class=\"dp2-dow dp2-wkh\" role=\"columnheader\" aria-label=\"${esc(L.ui.week)}\">${esc(L.ui.week)}</span>` : \"\";\n  for (let i = 0; i < 7; i++) { const d = (o.firstDay + i) % 7; head += `<span class=\"dp2-dow\" role=\"columnheader\" aria-label=\"${esc(L.days[d])}\">${esc(L.daysMin[d])}</span>`; }\n  let rows = \"\";\n  for (let r = 0; r < 6; r++) {\n    const rowStart = addDays(start, r * 7);\n    let cells = o.weekNumbers ? `<span class=\"dp2-wk\" role=\"rowheader\">${isoWeekOf(addDays(rowStart, (4 - o.firstDay + 7) % 7))}</span>` : \"\";\n    for (let i = 0; i < 7; i++) cells += dayCell(p, addDays(rowStart, i), tab, { y: p.viewY, m: p.viewM });\n    rows += `<div class=\"dp2-row\" role=\"row\">${cells}</div>`;\n  }\n  return `<div class=\"dp2-grid${o.weekNumbers ? \" dp2-grid--wk\" : \"\"}\" role=\"grid\" aria-label=\"${esc(cap(L.months[p.viewM - 1]))} ${p.viewY}\"><div class=\"dp2-row dp2-dows\" role=\"row\">${head}</div>${rows}</div>`;\n}\nfunction monthsGrid(p            )         {\n  const L = p.loc, sel = parseIso(p.start), cur = parseIso(p.today) ;\n  return `<div class=\"dp2-pick\" role=\"group\" aria-label=\"${esc(L.ui.month)}\">${L.monthsShort.map((name, i) => {\n    const m = i + 1, off = monthOutOfLimits(p, p.viewY, m);\n    return `<button type=\"button\" class=\"dp2-cell${sel && sel.y === p.viewY && sel.m === m ? \" is-selected\" : \"\"}${cur.y === p.viewY && cur.m === m ? \" is-today\" : \"\"}${off ? \" is-disabled\" : \"\"}\" data-dp-act=\"month\" data-dp-val=\"${m}\" aria-label=\"${esc(cap(L.months[i]))} ${p.viewY}\"${off ? ` aria-disabled=\"true\"` : \"\"}>${esc(cap(name.replace(/\\.$/, \"\")))}</button>`;\n  }).join(\"\")}</div>`;\n}\nfunction yearsGrid(p            )         {\n  const L = p.loc, first = Math.floor(p.viewY / 12) * 12, sel = parseIso(p.start), cur = parseIso(p.today) ;\n  let cells = \"\";\n  for (let y = first; y < first + 12; y++) {\n    const off = (p.options.min && y < parseIso(p.options.min) .y) || (p.options.max && y > parseIso(p.options.max) .y);\n    cells += `<button type=\"button\" class=\"dp2-cell${sel && sel.y === y ? \" is-selected\" : \"\"}${cur.y === y ? \" is-today\" : \"\"}${off ? \" is-disabled\" : \"\"}\" data-dp-act=\"year\" data-dp-val=\"${y}\"${off ? ` aria-disabled=\"true\"` : \"\"}>${y}</button>`;\n  }\n  return `<div class=\"dp2-pick\" role=\"group\" aria-label=\"${esc(L.ui.year)}\">${cells}</div>`;\n}\nfunction footer(p            )         {\n  const o = p.options, u = p.loc.ui;\n  const chips           = [];\n  if (o.shortcuts) {\n    const list                     = p.isRange ? [[\"last7\", u.last7], [\"last30\", u.last30], [\"thismonth\", u.thisMonth]] : [[\"tomorrow\", u.tomorrow], [\"week\", u.inWeek]];\n    for (const [id, label] of list) chips.push(`<button type=\"button\" class=\"dp2-chip\" data-dp-act=\"shortcut\" data-dp-val=\"${id}\">${esc(label)}</button>`);\n  }\n  if (o.todayButton && !p.isRange) chips.unshift(`<button type=\"button\" class=\"dp2-chip dp2-chip--accent\" data-dp-act=\"today\">${esc(u.today)}</button>`);\n  if (o.clearButton && p.start) chips.push(`<button type=\"button\" class=\"dp2-chip dp2-chip--quiet\" data-dp-act=\"clear\">${esc(u.clear)}</button>`);\n  return chips.length ? `<div class=\"dp2-foot\">${chips.join(\"\")}</div>` : \"\";\n}\nfunction calendarHtml(p            )         {\n  const L = p.loc, u = L.ui;\n  const title = p.viewMode === \"days\" ? `${cap(L.months[p.viewM - 1])} ${p.viewY}` : p.viewMode === \"months\" ? String(p.viewY) : `${Math.floor(p.viewY / 12) * 12} – ${Math.floor(p.viewY / 12) * 12 + 11}`;\n  const prev = p.viewMode === \"days\" ? u.prevMonth : p.viewMode === \"months\" ? u.prevYear : u.prevYears;\n  const next = p.viewMode === \"days\" ? u.nextMonth : p.viewMode === \"months\" ? u.nextYear : u.nextYears;\n  const body = p.viewMode === \"days\" ? daysGrid(p) : p.viewMode === \"months\" ? monthsGrid(p) : yearsGrid(p);\n  return `<div class=\"dp2-cal\"><div class=\"dp2-head\">${navBtn(\"prev\", \"‹\", prev)}<button type=\"button\" class=\"dp2-title\" data-dp-act=\"title\" aria-live=\"polite\" aria-label=\"${esc(`${title} — ${u.chooseView}`)}\">${esc(title)}<span class=\"dp2-caret\" aria-hidden=\"true\">▾</span></button>${navBtn(\"next\", \"›\", next)}</div>${body}${footer(p)}</div>`;\n}\nconst noticeHtml = (p            )         => p.notice ? `<div class=\"dp2-notice\" role=\"alert\">${esc(p.notice)}</div>` : \"\";\nconst summaryHtml = (p            )         => `<p class=\"dp2-summary\" aria-live=\"polite\">${esc(p.summary())}</p>`;\n\nfunction popupHtml(p            , r                 )         {\n  const u = p.loc.ui, o = p.options, ph = o.placeholder || (p.isRange ? u.placeholderRange : u.placeholder);\n  const name = esc(r.label || r.title || u.placeholder);\n  const field = `<div class=\"dp2-field\"><input class=\"dp2-input\" type=\"text\" data-dp-input data-dp-act=\"open\" value=\"${esc(p.display())}\" placeholder=\"${esc(ph)}\" aria-label=\"${name}\" aria-haspopup=\"dialog\" aria-expanded=\"${p.open}\" autocomplete=\"off\" spellcheck=\"false\"${o.readOnly ? \" readonly\" : \"\"}>`\n    + `<button type=\"button\" class=\"dp2-iconbtn\" data-dp-act=\"toggle\" aria-label=\"${esc(u.open)}\" aria-expanded=\"${p.open}\" title=\"${esc(u.open)}\"${o.readOnly ? \" disabled\" : \"\"}>${ICON_CAL}</button></div>`;\n  return `${r.title ? `<div class=\"dp2-label\">${esc(r.title)}</div>` : \"\"}${field}${noticeHtml(p)}${p.open ? `<div class=\"dp2-pop\" role=\"dialog\" aria-label=\"${esc(u.calendar)}\">${calendarHtml(p)}</div>` : \"\"}`;\n}\nfunction inlineHtml(p            , r                 )         {\n  return `${r.title ? `<div class=\"dp2-label\">${esc(r.title)}</div>` : \"\"}${calendarHtml(p)}${noticeHtml(p)}${summaryHtml(p)}`;\n}\nfunction stripHtml(p            , r                 )         {\n  const L = p.loc, u = L.ui, o = p.options, a = p.stripStart, b = addDays(a, o.stripDays - 1);\n  const pa = parseIso(a) , pb = parseIso(b) ;\n  const title = pa.y === pb.y && pa.m === pb.m ? `${cap(L.months[pa.m - 1])} ${pa.y}` : pa.y === pb.y ? `${cap(L.months[pa.m - 1])} – ${L.months[pb.m - 1]} ${pa.y}` : `${cap(L.monthsShort[pa.m - 1])} ${pa.y} – ${L.monthsShort[pb.m - 1]} ${pb.y}`;\n  const tab = diffDays(a, p.focusIso) >= 0 && diffDays(a, p.focusIso) < o.stripDays ? p.focusIso : (p.start && diffDays(a, p.start) >= 0 && diffDays(a, p.start) < o.stripDays ? p.start : a);\n  let days = \"\";\n  for (let i = 0; i < o.stripDays; i++) {\n    const iso = addDays(a, i), pi = parseIso(iso) , wd = weekdayOf(iso), off = p.isDisabled(iso), mark = p.marks.get(iso);\n    const isStart = iso === p.start, isEnd = p.isRange ? iso === p.end : isStart, inRange = p.isRange && p.start && p.end && iso > p.start && iso < p.end;\n    const cls = [\"dp2-sday\", (isStart || isEnd) && \"is-selected\", inRange && \"is-inrange\", p.today === iso && \"is-today\", off && \"is-disabled\", mark && \"has-mark\"].filter(Boolean).join(\" \");\n    days += `<button type=\"button\" class=\"${cls}\" data-dp-act=\"day\" data-dp-val=\"${iso}\" data-dp-day=\"${iso}\" tabindex=\"${iso === tab ? 0 : -1}\" aria-label=\"${esc(`${p.long(iso)}${mark?.label ? `, ${mark.label}` : \"\"}`)}\" aria-pressed=\"${isStart || isEnd || Boolean(inRange)}\"${off ? ` aria-disabled=\"true\"` : \"\"}${p.today === iso ? ` aria-current=\"date\"` : \"\"}><span class=\"dp2-sdow\">${esc(L.daysShort[wd].replace(/\\.$/, \"\"))}</span><span class=\"dp2-snum\">${pi.d}</span>${mark ? `<i class=\"dp2-dot\"${mark.color ? ` style=\"background:${mark.color}\"` : \"\"} aria-hidden=\"true\"></i>` : `<i class=\"dp2-dot dp2-dot--none\" aria-hidden=\"true\"></i>`}</button>`;\n  }\n  const todayBtn = o.todayButton ? `<button type=\"button\" class=\"dp2-chip dp2-chip--accent\" data-dp-act=\"today\">${esc(u.today)}</button>` : \"\";\n  return `${r.title ? `<div class=\"dp2-label\">${esc(r.title)}</div>` : \"\"}<div class=\"dp2-shead\">${navBtn(\"strip-prev\", \"‹\", u.prevWeek)}<span class=\"dp2-stitle\" aria-live=\"polite\">${esc(title)}</span>${navBtn(\"strip-next\", \"›\", u.nextWeek)}${todayBtn}</div><div class=\"dp2-sdays\" role=\"group\" aria-label=\"${esc(title)}\">${days}</div>${noticeHtml(p)}${summaryHtml(p)}`;\n}\nfunction wheelColumn(p            , part        )         {\n  const L = p.loc, base = parseIso(p.start || p.today) ;\n  const key = part === \"day\" ? \"d\" : part === \"month\" ? \"m\" : \"y\";\n  const pending = !p.start;\n  const yr = p.yearRange();\n  const lo = part === \"year\" ? yr.from : 1, hi = part === \"day\" ? (p.parts.m && p.parts.y ? daysInMonth(p.parts.y, p.parts.m) : daysInMonth(base.y, base.m)) : part === \"month\" ? 12 : yr.to;\n  const cur = Math.min(hi, Math.max(lo, p.parts[key] || base[key]));\n  const text = (n        )         => part === \"month\" ? cap(L.monthsShort[n - 1].replace(/\\.$/, \"\")) : part === \"day\" ? pad(n) : String(n);\n  let items = \"\";\n  for (let off = -2; off <= 2; off++) {\n    const n = cur + off;\n    if (n < lo || n > hi) { items += `<span class=\"dp2-witem dp2-witem--pad\" aria-hidden=\"true\"></span>`; continue; }\n    const disabled = p.partDisabled(part, n);\n    items += `<button type=\"button\" class=\"dp2-witem${off === 0 ? \" is-center\" : \"\"}${disabled ? \" is-disabled\" : \"\"}\" tabindex=\"-1\" data-dp-act=\"part\" data-dp-val=\"${part}:${n}\" data-dist=\"${Math.abs(off)}\"${off === 0 ? ` aria-current=\"true\"` : \"\"}${disabled ? ` aria-disabled=\"true\"` : \"\"}>${esc(text(n))}</button>`;\n  }\n  const name = part === \"day\" ? L.ui.day : part === \"month\" ? L.ui.month : L.ui.year;\n  return `<div class=\"dp2-wcol${pending ? \" is-pending\" : \"\"}\" role=\"spinbutton\" tabindex=\"0\" data-dp-wheel=\"${part}\" aria-label=\"${esc(name)}\" aria-valuenow=\"${cur}\" aria-valuemin=\"${lo}\" aria-valuemax=\"${hi}\" aria-valuetext=\"${esc(text(cur))}\" title=\"${esc(L.ui.wheelHint)}\">${items}</div>`;\n}\nfunction wheelHtml(p            , r                 )         {\n  const u = p.loc.ui, o = p.options;\n  const todayBtn = o.todayButton ? `<button type=\"button\" class=\"dp2-chip dp2-chip--accent\" data-dp-act=\"today\">${esc(u.today)}</button>` : \"\";\n  const clearBtn = o.clearButton && p.start ? `<button type=\"button\" class=\"dp2-chip dp2-chip--quiet\" data-dp-act=\"clear\">${esc(u.clear)}</button>` : \"\";\n  const order           = p.loc.code === \"en\" ? [\"month\", \"day\", \"year\"] : [\"day\", \"month\", \"year\"];\n  return `${r.title ? `<div class=\"dp2-label\">${esc(r.title)}</div>` : \"\"}<div class=\"dp2-wheel\" role=\"group\" aria-label=\"${esc(r.label || r.title || u.placeholder)}\"><div class=\"dp2-wband\" aria-hidden=\"true\"></div>${order.map((part) => wheelColumn(p, part)).join(\"\")}</div>${todayBtn || clearBtn ? `<div class=\"dp2-foot\">${todayBtn}${clearBtn}</div>` : \"\"}${noticeHtml(p)}${summaryHtml(p)}`;\n}\nfunction fieldsHtml(p            , r                 )         {\n  const L = p.loc, u = L.ui, yr = p.yearRange(), o = p.options;\n  const sel = (part        , name        , values          , text                       )         => {\n    const key = part === \"day\" ? \"d\" : part === \"month\" ? \"m\" : \"y\", cur = p.parts[key];\n    return `<label class=\"dp2-sel\"><span class=\"dp2-sel-name\">${esc(name)}</span><select class=\"dp2-select\" data-dp-part=\"${part}\" aria-label=\"${esc(name)}\"><option value=\"\"${cur ? \"\" : \" selected\"}>${esc(name)}</option>${values.map((n) => `<option value=\"${n}\"${cur === n ? \" selected\" : \"\"}${p.partDisabled(part, n) ? \" disabled\" : \"\"}>${esc(text(n))}</option>`).join(\"\")}</select></label>`;\n  };\n  const days = Array.from({ length: p.partDays() }, (_, i) => i + 1), months = Array.from({ length: 12 }, (_, i) => i + 1), years = Array.from({ length: yr.to - yr.from + 1 }, (_, i) => yr.from + i);\n  const parts = { day: sel(\"day\", u.day, days, (n) => String(n)), month: sel(\"month\", u.month, months, (n) => cap(L.months[n - 1])), year: sel(\"year\", u.year, years, (n) => String(n)) };\n  const order           = L.code === \"en\" ? [\"month\", \"day\", \"year\"] : [\"day\", \"month\", \"year\"];\n  const clearBtn = o.clearButton && (p.start || p.parts.d || p.parts.m || p.parts.y) ? `<div class=\"dp2-foot\"><button type=\"button\" class=\"dp2-chip dp2-chip--quiet\" data-dp-act=\"clear\">${esc(u.clear)}</button></div>` : \"\";\n  return `${r.title ? `<div class=\"dp2-label\">${esc(r.title)}</div>` : \"\"}<div class=\"dp2-fields\" role=\"group\" aria-label=\"${esc(r.label || r.title || u.placeholder)}\">${order.map((k) => parts[k]).join(\"\")}</div>${clearBtn}${noticeHtml(p)}${p.start ? summaryHtml(p) : \"\"}`;\n}\n/** HTML complet du composant. Les attributs data-dp-act, data-dp-val, data-dp-input, data-dp-part et data-dp-wheel sont lus par dpDispatch. */\nfunction renderDatePicker(p            , r                 )         {\n  const o = p.options;\n  const inner = o.style === \"popup\" ? popupHtml(p, r) : o.style === \"inline\" ? inlineHtml(p, r) : o.style === \"strip\" ? stripHtml(p, r) : o.style === \"wheel\" ? wheelHtml(p, r) : fieldsHtml(p, r);\n  const accent = /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : \"#2563eb\";\n  return `<div class=\"dp2 dp2--${o.style} dp2--${o.density}${p.open ? \" is-open\" : \"\"}${o.readOnly ? \" is-readonly\" : \"\"}${p.isRange ? \" is-range\" : \"\"}\" data-dp=\"${esc(r.id)}\" style=\"--dp-accent:${accent}\">${inner}</div>`;\n}\n\n// ───────────────────────────── événements partagés (Studio et site web) ─────────────────────────────\n                                                                                                                                             \n                                                                                                                                                                                                                                             \nconst NONE                   = { handled: false, changed: false, repaint: false, focus: null, preventDefault: false };\nconst cssAttr = (v        )         => v.replace(/[\"\\\\]/g, \"\\\\$&\");\nfunction focusAfter(p            , action        , val        )                {\n  switch (action) {\n    case \"day\": case \"today\": case \"shortcut\": return p.options.style === \"popup\" && !p.open ? \"[data-dp-input]\" : `[data-dp-day=\"${cssAttr(p.focusIso)}\"]`;\n    case \"toggle\": return p.open ? `[data-dp-day=\"${cssAttr(p.focusIso)}\"]` : \"[data-dp-act=\\\"toggle\\\"]\";\n    case \"open\": case \"close\": case \"clear\": return p.options.style === \"popup\" ? \"[data-dp-input]\" : null;\n    case \"prev\": case \"next\": case \"title\": return `[data-dp-act=\"${action}\"]`;\n    case \"month\": case \"year\": return \".dp2-title\";\n    case \"strip-prev\": case \"strip-next\": return `[data-dp-act=\"${action}\"]`;\n    case \"part\": return `[data-dp-part=\"${cssAttr(val.split(\":\")[0])}\"], [data-dp-wheel=\"${cssAttr(val.split(\":\")[0])}\"]`;\n    case \"wheel\": return `[data-dp-wheel=\"${cssAttr(val.split(\":\")[0])}\"]`;\n    default: return null;\n  }\n}\n/**\n * Traduit un événement du navigateur en opération sur le sélecteur. `kind` : click, change, keydown, wheel. `target` : l'élément visé.\n * Le résultat dit s'il faut redessiner, quel élément refocaliser et si l'événement « changement » du composant doit être déclenché.\n */\nfunction dpDispatch(p            , kind                                          , target               , ev                                                        = {})                   {\n  const done = (a             , focus               , prevent = true)                   => ({ handled: a.handled, changed: a.changed, repaint: a.repaint, focus, preventDefault: prevent && a.handled });\n  if (kind === \"click\") {\n    const el = target.closest(\"[data-dp-act]\"); if (!el) return NONE;\n    const action = el.getAttribute(\"data-dp-act\") || \"\", val = el.getAttribute(\"data-dp-val\") || \"\";\n    if (action === \"open\" && p.open) return NONE;\n    const a = p.act(action, val);\n    return done(a, focusAfter(p, action, val), action !== \"open\");\n  }\n  if (kind === \"change\") {\n    const input = target.closest(\"[data-dp-input]\");\n    if (input) { const a = p.act(\"input\", input.value ?? \"\"); return done(a, null, false); }\n    const part = target.closest(\"[data-dp-part]\");\n    if (part) { const k = part.getAttribute(\"data-dp-part\") || \"\"; const a = p.act(\"part\", `${k}:${part.value ?? \"\"}`); return done(a, focusAfter(p, \"part\", `${k}:`), false); }\n    return NONE;\n  }\n  if (kind === \"wheel\") {\n    const col = target.closest(\"[data-dp-wheel]\"); if (!col || !ev.deltaY) return NONE;\n    const k = col.getAttribute(\"data-dp-wheel\") || \"\";\n    const a = p.act(\"wheel\", `${k}:${ev.deltaY > 0 ? 1 : -1}`);\n    return done(a, focusAfter(p, \"wheel\", k));\n  }\n  const key = ev.key || \"\";\n  if (key === \"Escape\" && p.open) { const a = p.act(\"close\"); return done(a, \"[data-dp-input]\"); }\n  const col = target.closest(\"[data-dp-wheel]\");\n  if (col && (key === \"ArrowUp\" || key === \"ArrowDown\")) {\n    const k = col.getAttribute(\"data-dp-wheel\") || \"\";\n    const a = p.act(\"wheel\", `${k}:${key === \"ArrowDown\" ? 1 : -1}`);\n    return done(a, focusAfter(p, \"wheel\", k));\n  }\n  if (key === \"Enter\" && target.closest(\"[data-dp-input]\")) { const el = target.closest(\"[data-dp-input]\") ; const a = p.act(\"input\", el.value ?? \"\"); return done(a, \"[data-dp-input]\", false); }\n  const cell = target.closest(\"[data-dp-day]\");\n  if (cell && p.keyNav(key, ev.shiftKey === true)) return { handled: true, changed: false, repaint: true, focus: `[data-dp-day=\"${cssAttr(p.focusIso)}\"]`, preventDefault: true };\n  return NONE;\n}\n/** Ferme les calendriers déroulants ouverts (clic en dehors). Retourne les identifiants des sélecteurs modifiés. */\nfunction dpCloseOpen(pickers                                , exceptId = \"\")           {\n  const closed           = [];\n  for (const [id, p] of pickers) if (id !== exceptId && p.open) { p.open = false; p.viewMode = \"days\"; closed.push(id); }\n  return closed;\n}\n\n                                \n                          \n                      \n                                                                                                                       \n                                                               \n                                                                                     \n \n/** Garde le calendrier déroulant dans la fenêtre : il passe au-dessus du champ s'il manque de place en bas et se décale s'il déborde à droite ou à gauche. */\nfunction dpPlacePopover(pop               , viewportW        , viewportH        )       {\n  pop.classList.remove(\"is-up\"); pop.style.left = \"\";\n  const r = pop.getBoundingClientRect(), k = (pop.offsetWidth ? r.width / pop.offsetWidth : 1) || 1;\n  if (r.bottom > viewportH - 8) { const host = pop.parentElement?.getBoundingClientRect(); if (host && host.top - r.height - 6 >= 8) pop.classList.add(\"is-up\"); }\n  const r2 = pop.getBoundingClientRect();\n  let dx = 0;\n  if (r2.right > viewportW - 8) dx = viewportW - 8 - r2.right;\n  if (r2.left + dx < 8) dx = 8 - r2.left;\n  if (dx) pop.style.left = `${dx / k}px`;\n}\n\n\n(function () {\n  \"use strict\";\n  var registry = [];\n  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }\n  function hydrate(host) {\n    var cfgNode = host.querySelector(\"script[data-dp-config]\");\n    if (!cfgNode) return;\n    var cfg; try { cfg = JSON.parse(cfgNode.textContent || \"{}\"); } catch (e) { return; }\n    var view = host.querySelector(\".dp-site-view\");\n    var p = datePickerFromProps(cfg.props || {});\n    var opts = { id: cfg.id, title: cfg.title || \"\", label: cfg.label || \"\" };\n    var entry = { id: cfg.id, p: p, host: host, view: view, paint: null };\n    function announce() {\n      host.setAttribute(\"data-value\", p.valueText());\n      try { host.dispatchEvent(new CustomEvent(\"berkios:datechange\", { bubbles: true, detail: { id: cfg.id, value: p.valueText(), start: p.start, end: p.end } })); } catch (e) {}\n    }\n    function paint(focus) {\n      view.innerHTML = renderDatePicker(p, opts);\n      var pop = view.querySelector(\".dp2-pop\");\n      if (pop) dpPlacePopover(pop, window.innerWidth, window.innerHeight);\n      if (!focus) return;\n      var el = view.querySelector(focus);\n      if (!el) return;\n      el.focus();\n      if (el.tagName === \"INPUT\" && el.type === \"text\" && el.setSelectionRange) { try { var n = el.value.length; el.setSelectionRange(n, n); } catch (e) {} }\n    }\n    entry.paint = paint;\n    function run(kind, ev) {\n      var other = false;\n      if (kind === \"click\") { for (var i = 0; i < registry.length; i++) { var o = registry[i]; if (o !== entry && o.p.open) { o.p.open = false; o.p.viewMode = \"days\"; o.paint(); other = true; } } }\n      var r = dpDispatch(p, kind, ev.target, { key: ev.key, shiftKey: ev.shiftKey, deltaY: ev.deltaY });\n      if (r.preventDefault) ev.preventDefault();\n      if (r.handled && r.repaint) paint(r.focus);\n      if (r.changed) announce();\n      return other || r.handled;\n    }\n    view.addEventListener(\"click\", function (ev) { run(\"click\", ev); });\n    view.addEventListener(\"change\", function (ev) { run(\"change\", ev); });\n    view.addEventListener(\"keydown\", function (ev) { run(\"keydown\", ev); });\n    view.addEventListener(\"wheel\", function (ev) { run(\"wheel\", ev); }, { passive: false });\n    registry.push(entry);\n    host.setAttribute(\"data-value\", p.valueText());\n    paint();\n  }\n  document.addEventListener(\"click\", function (ev) {\n    var inside = closest(ev.target, \"[data-dp]\");\n    var id = inside ? inside.getAttribute(\"data-dp\") : \"\";\n    for (var i = 0; i < registry.length; i++) { var o = registry[i]; if (o.id !== id && o.p.open) { o.p.open = false; o.p.viewMode = \"days\"; o.paint(); } }\n  });\n  window.addEventListener(\"resize\", function () { for (var i = 0; i < registry.length; i++) { var pop = registry[i].view.querySelector(\".dp2-pop\"); if (pop) dpPlacePopover(pop, window.innerWidth, window.innerHeight); } });\n  function start() {\n    var hosts = document.querySelectorAll(\"[data-dp-site]\");\n    for (var i = 0; i < hosts.length; i++) hydrate(hosts[i]);\n  }\n  if (document.readyState === \"loading\") document.addEventListener(\"DOMContentLoaded\", start); else start();\n})();\n})();\n";
/** Feuille de style des sélecteurs (à ajouter à site.css). */
export const DATEPICKER_CSS = "/* ───────── DatePicker (v0.7.309) : sélecteur de date moderne, 5 styles, responsive ───────── */\n.dp2 {\n  --dp-accent: #2563eb; --dp-on-accent: #fff; --dp-bg: #fff; --dp-fg: #1d2433; --dp-muted: #667085; --dp-line: #e4e7ec; --dp-hover: #f2f4f7;\n  --dp-soft: color-mix(in srgb, var(--dp-accent) 14%, transparent); --dp-cell: 34px; --dp-radius: 10px;\n  position: relative; box-sizing: border-box; width: 100%; max-width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: flex-start; gap: 6px;\n  padding: 6px 10px; font: inherit; color: inherit; line-height: 1.25; container-type: inline-size; container-name: dp; text-align: left;\n}\n:where(.dp2) *, :where(.dp2) *::before, :where(.dp2) *::after { box-sizing: border-box; }\n.dp2--popup { justify-content: center; }\n.dp2.is-open { z-index: 50; }\n.dp2--compact { --dp-cell: 28px; font-size: .92em; }\n.dp2--comfortable { --dp-cell: 42px; }\n#canvas.runtime-theme-dark .dp2 { --dp-bg: #1f2937; --dp-fg: #e5e7eb; --dp-muted: #9ca3af; --dp-line: #4b5563; --dp-hover: #374151; --dp-soft: color-mix(in srgb, var(--dp-accent) 30%, transparent); }\n:where(.dp2) :where(button, select, input) { font: inherit; color: inherit; }\n:where(.dp2) :where(button) { cursor: pointer; border: 0; background: transparent; margin: 0; }\n:where(.dp2) :focus-visible { outline: 2px solid var(--dp-accent); outline-offset: 1px; }\n.dp2-label { font-size: .78em; font-weight: 600; color: var(--dp-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dp2-notice { font-size: .8em; color: #b42318; }\n.dp2-summary { margin: 0; font-size: .82em; color: var(--dp-muted); overflow-wrap: anywhere; }\n.dp2-ico { width: 1.25em; height: 1.25em; display: block; }\n/* Champ du style « déroulant » */\n.dp2-field { display: flex; align-items: center; gap: 4px; min-width: 0; }\n.dp2-input { flex: 1 1 auto; min-width: 0; width: 100%; height: 32px; padding: 0 4px; border: 0; background: transparent; outline-offset: 2px; text-overflow: ellipsis; }\n.dp2-input::placeholder { color: var(--dp-muted); opacity: .8; }\n.dp2-iconbtn { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 8px; color: var(--dp-accent); }\n.dp2-iconbtn:hover:not(:disabled) { background: var(--dp-soft); }\n.dp2-iconbtn:disabled { color: var(--dp-muted); cursor: default; }\n.dp2-pop { position: absolute; left: 0; top: calc(100% + 6px); z-index: 40; width: min(320px, calc(100vw - 16px)); padding: 10px; background: var(--dp-bg); color: var(--dp-fg);\n  border: 1px solid var(--dp-line); border-radius: 14px; box-shadow: 0 14px 34px rgba(16,24,40,.2), 0 2px 6px rgba(16,24,40,.08); container-type: inline-size; animation: dp2-in .12s ease-out; }\n.dp2-pop.is-up { top: auto; bottom: calc(100% + 6px); }\n@keyframes dp2-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }\n/* Calendrier */\n.dp2-cal { display: flex; flex-direction: column; gap: 6px; width: 100%; min-width: 0; color: var(--dp-fg); }\n.dp2--inline .dp2-cal { flex: 1 1 auto; min-height: 0; }\n.dp2-head { display: flex; align-items: center; gap: 4px; }\n.dp2-nav { flex: 0 0 auto; width: 32px; height: 32px; border-radius: 8px; font-size: 1.3em; line-height: 1; color: var(--dp-fg); }\n.dp2-nav:hover:not(:disabled), .dp2-title:hover { background: var(--dp-hover); }\n.dp2-title { flex: 1 1 auto; min-width: 0; height: 32px; border-radius: 8px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 4px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }\n.dp2-caret { font-size: .7em; color: var(--dp-muted); }\n.dp2-grid { display: grid; gap: 2px 0; min-width: 0; }\n.dp2-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }\n.dp2-grid--wk .dp2-row { grid-template-columns: 2.2em repeat(7, minmax(0, 1fr)); }\n.dp2-dow, .dp2-wkh { display: flex; align-items: center; justify-content: center; height: 26px; font-size: .74em; font-weight: 700; color: var(--dp-muted); text-transform: uppercase; letter-spacing: .02em; }\n.dp2-wk { display: flex; align-items: center; justify-content: center; font-size: .72em; color: var(--dp-muted); }\n.dp2-day { position: relative; display: flex; align-items: center; justify-content: center; min-height: var(--dp-cell); border-radius: var(--dp-radius); font-size: clamp(11px, 4.3cqi, 15px); color: var(--dp-fg); }\n.dp2--inline .dp2-day { font-size: clamp(11px, 4.3cqi, 16px); }\n.dp2-day:hover:not(.is-disabled):not(.is-selected) { background: var(--dp-hover); }\n.dp2-day.is-out { color: var(--dp-muted); opacity: .55; }\n.dp2-day.is-today { box-shadow: inset 0 0 0 1.5px var(--dp-accent); font-weight: 700; }\n.dp2-day.is-selected, .dp2-sday.is-selected { background: var(--dp-accent); color: var(--dp-on-accent); font-weight: 700; opacity: 1; box-shadow: none; }\n.dp2-day.is-inrange, .dp2-sday.is-inrange { background: var(--dp-soft); border-radius: 0; }\n.dp2-day.is-start { border-radius: var(--dp-radius) 0 0 var(--dp-radius); }\n.dp2-day.is-end { border-radius: 0 var(--dp-radius) var(--dp-radius) 0; }\n.dp2-day.is-start.is-end { border-radius: var(--dp-radius); }\n.dp2-day.is-disabled, .dp2-sday.is-disabled, .dp2-cell.is-disabled, .dp2-witem.is-disabled { opacity: .35; cursor: not-allowed; }\n.dp2-day.is-disabled .dp2-num { text-decoration: line-through; text-decoration-thickness: 1px; }\n.dp2-dot { position: absolute; bottom: 3px; left: 50%; width: 5px; height: 5px; margin-left: -2.5px; border-radius: 50%; background: var(--dp-accent); box-shadow: 0 0 0 1.5px var(--dp-bg); }\n.dp2-dot--none { visibility: hidden; }\n.dp2-pick { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }\n.dp2-cell { min-height: 40px; border-radius: var(--dp-radius); font-weight: 600; color: var(--dp-fg); }\n.dp2-cell:hover:not(.is-disabled):not(.is-selected) { background: var(--dp-hover); }\n.dp2-cell.is-today { box-shadow: inset 0 0 0 1.5px var(--dp-accent); }\n.dp2-cell.is-selected { background: var(--dp-accent); color: var(--dp-on-accent); }\n.dp2-foot { display: flex; flex-wrap: wrap; gap: 6px; }\n.dp2-chip { min-height: 30px; padding: 0 12px; border-radius: 999px; font-size: .84em; font-weight: 600; background: var(--dp-hover); color: var(--dp-fg); }\n.dp2-chip:hover { background: var(--dp-soft); }\n.dp2-chip--accent { background: var(--dp-soft); color: var(--dp-accent); }\n.dp2-chip--quiet { background: transparent; color: var(--dp-muted); margin-left: auto; }\n/* Bande de semaine */\n.dp2-shead { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }\n.dp2-stitle { flex: 1 1 auto; min-width: 0; font-weight: 700; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dp2-sdays { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(46px, 1fr); gap: 6px; overflow-x: auto; scroll-snap-type: x proximity; padding: 2px 1px 4px; }\n.dp2-sday { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 64px; padding: 6px 2px 10px; border: 1px solid var(--dp-line); border-radius: 14px; scroll-snap-align: center; color: var(--dp-fg); }\n.dp2-sday:hover:not(.is-disabled):not(.is-selected) { background: var(--dp-hover); }\n.dp2-sday.is-today { border-color: var(--dp-accent); }\n.dp2-sdow { font-size: .72em; text-transform: uppercase; letter-spacing: .03em; opacity: .75; }\n.dp2-snum { font-size: 1.25em; font-weight: 700; line-height: 1.1; }\n.dp2-sday .dp2-dot { bottom: 4px; }\n/* Molettes */\n.dp2-wheel { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; padding: 2px; }\n.dp2-wband { position: absolute; left: 2px; right: 2px; top: calc(50% - 17px); height: 34px; border-radius: var(--dp-radius); background: var(--dp-soft); pointer-events: none; }\n.dp2-wcol { position: relative; display: flex; flex-direction: column; border-radius: var(--dp-radius); touch-action: pan-y; }\n.dp2-witem { height: 34px; display: flex; align-items: center; justify-content: center; border-radius: var(--dp-radius); font-size: 1em; color: var(--dp-fg); }\n.dp2-witem--pad { pointer-events: none; }\n.dp2-witem[data-dist=\"1\"] { opacity: .62; font-size: .95em; }\n.dp2-witem[data-dist=\"2\"] { opacity: .32; font-size: .88em; }\n.dp2-witem.is-center { font-weight: 700; color: var(--dp-accent); }\n.dp2-wcol.is-pending .dp2-witem.is-center { opacity: .6; }\n.dp2-witem:hover:not(.is-center):not(.is-disabled) { background: var(--dp-hover); }\n/* Listes jour / mois / année */\n.dp2-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(86px, 1fr)); gap: 8px; }\n.dp2-sel { display: flex; flex-direction: column; gap: 2px; min-width: 0; }\n.dp2-sel-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }\n.dp2-select { width: 100%; min-height: 38px; padding: 0 8px; border: 1px solid var(--dp-line); border-radius: var(--dp-radius); background: var(--dp-bg); color: var(--dp-fg); }\n/* Petits cadres et écrans tactiles */\n@container dp (max-width: 260px) { .dp2-wk, .dp2-wkh { display: none; } .dp2-grid--wk .dp2-row { grid-template-columns: repeat(7, minmax(0, 1fr)); } .dp2-chip { padding: 0 8px; } }\n@container dp (max-width: 190px) { .dp2-summary { display: none; } .dp2-title { font-size: .9em; } .dp2-dow { font-size: .68em; } }\n@media (pointer: coarse) { .dp2-nav, .dp2-iconbtn, .dp2-title { min-width: 44px; min-height: 44px; } .dp2-chip { min-height: 38px; } .dp2 { --dp-cell: max(var(--dp-cell), 40px); } .dp2-witem { height: 40px; } .dp2-wband { top: calc(50% - 20px); height: 40px; } }\n@media (prefers-reduced-motion: reduce) { .dp2-pop { animation: none; } }";
