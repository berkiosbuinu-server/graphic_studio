// BERKIOS GRAPHIC Studio — composant « Champ de texte simple (TextField) » moderne.
//
// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet
// (`widget.textField`), la valide, transforme le texte saisi (casse, espaces), filtre les suggestions
// et produit le HTML du champ. Le Studio, le moteur de site web et les tests utilisent exactement ce code.
// Le comportement dans le navigateur (effacer, compteur, suggestions…) est dans `textfield-dom.ts`.

export const TEXTFIELD_COMPONENT_ID = "input.textfield";

export type TfVariant = "outlined" | "filled" | "underline" | "pill";
export type TfSize = "sm" | "md" | "lg";
/** floating : libellé flottant ; above : libellé au-dessus ; placeholder : le texte du composant sert de texte indicatif ; none : aucun libellé. */
export type TfLabelMode = "floating" | "above" | "placeholder" | "none";
export type TfInputMode = "text" | "numeric" | "decimal" | "tel" | "email" | "url" | "search" | "none";
export type TfAutocapitalize = "none" | "sentences" | "words" | "characters";
export type TfTransform = "none" | "uppercase" | "lowercase" | "capitalize" | "sentence";
export type TfAlign = "left" | "center" | "right";
export type TfBoxEffect = "none" | "shadow" | "glow";
export type TfSuggestMode = "contains" | "starts";
export type TfEnterKey = "enter" | "next" | "done" | "go" | "search" | "send";

export interface TextFieldConfig {
  variant: TfVariant;
  size: TfSize;
  labelMode: TfLabelMode;
  /** Indication affichée dans le champ vide (avec un libellé flottant : seulement quand le champ a le focus). */
  placeholder: string;
  /** Texte d'aide sous le champ. */
  helper: string;
  /** Texte fixe avant / après la saisie (ex. « +243 », « kg »). */
  prefix: string;
  suffix: string;
  /** Pictogramme (emoji ou 1 à 3 caractères) avant / après la saisie. */
  leadingIcon: string;
  trailingIcon: string;
  /** Bouton « effacer » quand le champ contient du texte. */
  clearable: boolean;
  /** Compteur de caractères (« 12 / 80 » si une longueur maximale est définie). */
  showCounter: boolean;
  readOnly: boolean;
  disabled: boolean;
  spellcheck: boolean;
  selectOnFocus: boolean;
  inputMode: TfInputMode;
  /** Jeton `autocomplete` HTML (« off », « name », « email »…). Vide = laisser le navigateur décider. */
  autocomplete: string;
  autocapitalize: TfAutocapitalize;
  enterKeyHint: TfEnterKey;
  /** La touche Entrée passe au champ suivant. */
  enterNext: boolean;
  transform: TfTransform;
  /** Supprime les espaces au début et à la fin quand le champ perd le focus. */
  trim: boolean;
  /** Remplace les espaces multiples par un seul quand le champ perd le focus. */
  collapseSpaces: boolean;
  suggestions: string[];
  suggestMode: TfSuggestMode;
  maxSuggestions: number;
  hAlign: TfAlign;
  letterSpacing: number;
  boxEffect: TfBoxEffect;
  /** Couleur du focus, des effets et du libellé actif. */
  accentColor: string;
}

export const TF_VARIANTS: readonly TfVariant[] = ["outlined", "filled", "underline", "pill"];
export const TF_SIZES: readonly TfSize[] = ["sm", "md", "lg"];
export const TF_LABEL_MODES: readonly TfLabelMode[] = ["floating", "above", "placeholder", "none"];
export const TF_INPUT_MODES: readonly TfInputMode[] = ["text", "numeric", "decimal", "tel", "email", "url", "search", "none"];
export const TF_AUTOCAPITALIZE: readonly TfAutocapitalize[] = ["none", "sentences", "words", "characters"];
export const TF_TRANSFORMS: readonly TfTransform[] = ["none", "uppercase", "lowercase", "capitalize", "sentence"];
export const TF_ALIGNS: readonly TfAlign[] = ["left", "center", "right"];
export const TF_BOX_EFFECTS: readonly TfBoxEffect[] = ["none", "shadow", "glow"];
export const TF_SUGGEST_MODES: readonly TfSuggestMode[] = ["contains", "starts"];
export const TF_ENTER_KEYS: readonly TfEnterKey[] = ["enter", "next", "done", "go", "search", "send"];
export const TF_AUTOCOMPLETE_TOKENS: readonly string[] = [
  "", "off", "on", "name", "given-name", "family-name", "username", "email", "tel", "street-address", "postal-code", "address-level2",
  "country-name", "organization", "organization-title", "one-time-code", "bday", "url",
];

export const TF_LABELS = {
  variant: { outlined: "Contour", filled: "Rempli", underline: "Soulignement", pill: "Pilule (arrondi complet)" },
  size: { sm: "Compact", md: "Normal", lg: "Grand" },
  labelMode: { floating: "Libellé flottant", above: "Libellé au-dessus", placeholder: "Texte indicatif seulement", none: "Aucun libellé" },
  inputMode: { text: "Texte", numeric: "Clavier numérique (chiffres)", decimal: "Clavier décimal", tel: "Téléphone", email: "E-mail", url: "Adresse web", search: "Recherche", none: "Aucun clavier virtuel" },
  autocapitalize: { none: "Jamais", sentences: "Début de phrase", words: "Chaque mot", characters: "Tout en majuscules" },
  transform: { none: "Aucune", uppercase: "MAJUSCULES", lowercase: "minuscules", capitalize: "Chaque Mot En Capitale", sentence: "Début de phrase en capitale" },
  hAlign: { left: "Gauche", center: "Centre", right: "Droite" },
  boxEffect: { none: "Aucun", shadow: "Ombre portée", glow: "Halo" },
  suggestMode: { contains: "Contient la saisie", starts: "Commence par la saisie" },
  enterKeyHint: { enter: "Entrée", next: "Suivant", done: "Terminé", go: "Aller", search: "Rechercher", send: "Envoyer" },
  autocomplete: {
    "": "Selon le navigateur", off: "Désactivée", on: "Activée", name: "Nom complet", "given-name": "Prénom", "family-name": "Nom de famille", username: "Identifiant",
    email: "Adresse e-mail", tel: "Téléphone", "street-address": "Adresse", "postal-code": "Code postal", "address-level2": "Ville", "country-name": "Pays",
    organization: "Organisation", "organization-title": "Fonction", "one-time-code": "Code à usage unique", bday: "Date de naissance", url: "Site web",
  } as Record<string, string>,
} as const;

export const DEFAULT_TEXTFIELD: TextFieldConfig = {
  variant: "outlined", size: "md", labelMode: "floating", placeholder: "", helper: "", prefix: "", suffix: "", leadingIcon: "", trailingIcon: "",
  clearable: true, showCounter: false, readOnly: false, disabled: false, spellcheck: false, selectOnFocus: false,
  inputMode: "text", autocomplete: "", autocapitalize: "none", enterKeyHint: "enter", enterNext: false,
  transform: "none", trim: false, collapseSpaces: false,
  suggestions: [], suggestMode: "contains", maxSuggestions: 6,
  hAlign: "left", letterSpacing: 0, boxEffect: "none", accentColor: "#2563eb",
};

export function defaultTextFieldConfig(): TextFieldConfig { return { ...DEFAULT_TEXTFIELD, suggestions: [] }; }

/**
 * Vrai pour un champ de texte « moderne » :
 *  - le composant « Champ de texte simple (TextField) » du catalogue (identifiant stable ou ancien libellé) ;
 *  - le champ de saisie ordinaire de la palette (type « input » sans composant de catalogue) quand son type est texte, e-mail, téléphone ou adresse web.
 * Les autres champs (nombre, date, heure, mot de passe, listes, couleur…) gardent leur rendu propre.
 */
export function isTextFieldComponent(w: { type?: string; componentId?: string; catalogType?: string; inputKind?: string }): boolean {
  if (w.componentId === TEXTFIELD_COMPONENT_ID || /textfield|champ de texte simple/i.test(w.catalogType || "")) return true;
  return w.type === "input" && !w.componentId && !(w.catalogType || "").trim() && (!w.inputKind || ["text", "email", "tel", "url"].includes(w.inputKind));
}

// ───────────────────────── Validation de la configuration ─────────────────────────

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback);
const int = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const dec = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const hex = (v: unknown, fallback: string): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "");

/** Liste de suggestions : tableau ou texte « une par ligne » ; sans doublon, 300 au plus, 120 caractères chacune. */
export function normalizeSuggestions(raw: unknown): string[] {
  const source = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/\r?\n/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of source) {
    if (typeof item !== "string") continue;
    const value = item.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
    if (out.length >= 300) break;
  }
  return out;
}

/** Normalise une configuration reçue d'un fichier projet (valeurs inconnues ou hors limites remplacées par les défauts). */
export function normalizeTextFieldConfig(raw: unknown): TextFieldConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_TEXTFIELD;
  const ac = typeof r.autocomplete === "string" && TF_AUTOCOMPLETE_TOKENS.includes(r.autocomplete) ? r.autocomplete : d.autocomplete;
  return {
    variant: oneOf(r.variant, TF_VARIANTS, d.variant),
    size: oneOf(r.size, TF_SIZES, d.size),
    labelMode: oneOf(r.labelMode, TF_LABEL_MODES, d.labelMode),
    placeholder: text(r.placeholder, 200),
    helper: text(r.helper, 300),
    prefix: text(r.prefix, 16),
    suffix: text(r.suffix, 16),
    leadingIcon: text(r.leadingIcon, 4),
    trailingIcon: text(r.trailingIcon, 4),
    clearable: bool(r.clearable, d.clearable),
    showCounter: bool(r.showCounter, d.showCounter),
    readOnly: bool(r.readOnly, d.readOnly),
    disabled: bool(r.disabled, d.disabled),
    spellcheck: bool(r.spellcheck, d.spellcheck),
    selectOnFocus: bool(r.selectOnFocus, d.selectOnFocus),
    inputMode: oneOf(r.inputMode, TF_INPUT_MODES, d.inputMode),
    autocomplete: ac,
    autocapitalize: oneOf(r.autocapitalize, TF_AUTOCAPITALIZE, d.autocapitalize),
    enterKeyHint: oneOf(r.enterKeyHint, TF_ENTER_KEYS, d.enterKeyHint),
    enterNext: bool(r.enterNext, d.enterNext),
    transform: oneOf(r.transform, TF_TRANSFORMS, d.transform),
    trim: bool(r.trim, d.trim),
    collapseSpaces: bool(r.collapseSpaces, d.collapseSpaces),
    suggestions: normalizeSuggestions(r.suggestions),
    suggestMode: oneOf(r.suggestMode, TF_SUGGEST_MODES, d.suggestMode),
    maxSuggestions: int(r.maxSuggestions, 1, 12, d.maxSuggestions),
    hAlign: oneOf(r.hAlign, TF_ALIGNS, d.hAlign),
    letterSpacing: dec(r.letterSpacing, -2, 12, d.letterSpacing),
    boxEffect: oneOf(r.boxEffect, TF_BOX_EFFECTS, d.boxEffect),
    accentColor: hex(r.accentColor, d.accentColor),
  };
}

/** Configuration effective d'un composant : celle enregistrée, ou les valeurs par défaut pour un ancien projet. */
export function textFieldConfigOf(w: { textField?: unknown }): TextFieldConfig {
  return w.textField ? normalizeTextFieldConfig(w.textField) : defaultTextFieldConfig();
}

// ───────────────────────── Transformation du texte saisi ─────────────────────────

/** Casse appliquée pendant la saisie. Les mots sont délimités par les espaces, tirets et apostrophes (« Jean-Pierre », « N’Djamena »). */
export function applyTransform(value: string, mode: TfTransform): string {
  switch (mode) {
    case "uppercase": return value.toLocaleUpperCase();
    case "lowercase": return value.toLocaleLowerCase();
    case "capitalize": return value.replace(/(^|[\s\-'’])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
    case "sentence": return value.replace(/(^\s*|[.!?…]\s+)(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
    default: return value;
  }
}

/** Nettoyage des espaces à la fin de la saisie. */
export function normalizeSpaces(value: string, opts: { trim: boolean; collapseSpaces: boolean }): string {
  let v = value;
  if (opts.collapseSpaces) v = v.replace(/[ \t ]{2,}/g, " ");
  if (opts.trim) v = v.trim();
  return v;
}

/** Texte du compteur : « 12 » ou « 12 / 80 ». La longueur est comptée en caractères visibles (points de code). */
export function counterText(value: string, maxLength: number): string {
  const n = Array.from(value).length;
  return maxLength > 0 ? `${n} / ${maxLength}` : String(n);
}

// ───────────────────────── Suggestions ─────────────────────────

export interface TfSuggestion { text: string; start: number; end: number }

/** Passe en minuscules sans accents et mémorise, pour chaque caractère obtenu, sa position dans le texte d'origine. */
function foldWithMap(source: string): { folded: string; map: number[]; ends: number[] } {
  let folded = "";
  const map: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const ch of source) {
    const f = ch.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
    for (const unit of f) {
      for (let k = 0; k < unit.length; k++) { map.push(index); ends.push(index + ch.length); }
      folded += unit;
    }
    index += ch.length;
  }
  return { folded, map, ends };
}

/** Suggestions correspondant à la saisie (sans tenir compte des majuscules ni des accents), avec la partie à surligner. */
export function filterSuggestions(list: readonly string[], query: string, opts: { mode: TfSuggestMode; max: number }): TfSuggestion[] {
  const q = foldWithMap(query.trim()).folded;
  if (!q) return [];
  const out: TfSuggestion[] = [];
  for (const item of list) {
    const f = foldWithMap(item);
    const at = opts.mode === "starts" ? (f.folded.startsWith(q) ? 0 : -1) : f.folded.indexOf(q);
    if (at < 0) continue;
    if (f.folded === q) continue; // déjà saisie en entier
    out.push({ text: item, start: f.map[at], end: f.ends[at + q.length - 1] });
    if (out.length >= opts.max) break;
  }
  return out;
}

const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c] as string));

/** HTML d'une suggestion : texte échappé, partie correspondante entre <mark>. */
export function suggestionHtml(s: TfSuggestion): string {
  return `${escHtml(s.text.slice(0, s.start))}<mark>${escHtml(s.text.slice(s.start, s.end))}</mark>${escHtml(s.text.slice(s.end))}`;
}

// ───────────────────────── Mise en page et HTML ─────────────────────────

export interface TextFieldStyle {
  background?: string;
  color?: string;
  fontSize?: number;
  fontWeight?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
}

const CSS_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const color = (v: unknown, fallback: string): string => (typeof v === "string" && CSS_COLOR.test(v.trim()) ? v.trim() : fallback);
const px = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Propriétés CSS personnalisées du champ (couleurs, bordure, arrondi) calculées depuis le style du composant. */
export function textFieldCssVars(cfg: TextFieldConfig, style: TextFieldStyle = {}): string {
  const radius = cfg.variant === "pill" ? 999 : px(style.radius, 0, 60, 8);
  const bw = cfg.variant === "underline" ? Math.max(1, px(style.borderWidth, 0, 8, 1)) : px(style.borderWidth, 0, 8, 1);
  const vars: string[] = [
    `--tf-bg:${color(style.background, "#ffffff")}`,
    `--tf-fg:${color(style.color, "#182230")}`,
    `--tf-bd:${color(style.borderColor, "#cbd5e1")}`,
    `--tf-bw:${bw}px`,
    `--tf-r:${radius}px`,
    `--tf-fs:${px(style.fontSize, 8, 96, 14)}px`,
    `--tf-fw:${style.fontWeight === "bold" ? 700 : 400}`,
    `--tf-accent:${cfg.accentColor}`,
    `--tf-align:${cfg.hAlign}`,
    `--tf-ls:${cfg.letterSpacing}px`,
  ];
  return vars.join(";");
}

export interface TextFieldMarkupInput {
  /** Identifiant DOM unique (lettres, chiffres, tirets). */
  id: string;
  cfg: TextFieldConfig;
  /** Libellé du composant (texte brut, non échappé). */
  label: string;
  labelHtml?: string;
  value: string;
  /** Type HTML du champ : text, email, tel ou url. */
  type?: string;
  /** Lecture/saisie : faux = aperçu inerte (mode création du Studio). */
  interactive: boolean;
  style?: TextFieldStyle;
  /** Longueur maximale (0 = aucune) : sert au compteur et à l'attribut maxlength. */
  maxLength?: number;
  required?: boolean;
  /** Attributs HTML supplémentaires du champ, déjà échappés (liaison, masque, motif…). */
  controlAttrs?: string;
  /** Nom du champ de formulaire (site web). */
  name?: string;
  /** Classes ajoutées à l'élément racine (ex. « w-body » dans le Studio, « tf-site » sur le site). */
  rootClass?: string;
  /** Style en ligne ajouté à la racine (déjà échappé). */
  rootStyle?: string;
  /** Pictogramme du composant (HTML déjà échappé), utilisé comme icône de début si aucune n'est définie. */
  iconHtml?: string;
}

/** Classes décrivant la présentation du champ. */
export function textFieldClasses(cfg: TextFieldConfig, labelMode: TfLabelMode): string[] {
  return ["tf-root", `tf-${cfg.variant}`, `tf-${cfg.size}`, `tf-label-${labelMode}`, cfg.boxEffect !== "none" ? `tf-fx-${cfg.boxEffect}` : "", cfg.disabled ? "is-disabled" : "", cfg.readOnly ? "is-readonly" : ""].filter(Boolean);
}

/** Mode de libellé réellement appliqué : sans libellé, le champ flottant et le libellé au-dessus se replient sur le texte indicatif. */
export function effectiveLabelMode(cfg: TextFieldConfig, label: string): TfLabelMode {
  if (!label.trim() && (cfg.labelMode === "floating" || cfg.labelMode === "above")) return "none";
  return cfg.labelMode;
}

/** HTML complet du champ (un seul élément racine). Tout le texte variable est échappé. */
export function textFieldMarkup(o: TextFieldMarkupInput): string {
  const cfg = o.cfg;
  const label = o.label.trim();
  const mode = effectiveLabelMode(cfg, label);
  const id = `${o.id}-input`;
  const max = o.maxLength && o.maxLength > 0 ? Math.floor(o.maxLength) : 0;
  const type = o.type && /^(text|email|tel|url|search)$/.test(o.type) ? o.type : "text";
  const placeholder = mode === "placeholder" ? (cfg.placeholder || label) : cfg.placeholder;
  const lead = cfg.leadingIcon ? `<span class="tf-icon tf-lead" aria-hidden="true">${escHtml(cfg.leadingIcon)}</span>` : (o.iconHtml ? `<span class="tf-icon tf-lead">${o.iconHtml}</span>` : "");
  const trail = cfg.trailingIcon ? `<span class="tf-icon tf-trail" aria-hidden="true">${escHtml(cfg.trailingIcon)}</span>` : "";
  const inert = !o.interactive;
  const attrs = [
    `class="tf-input w-native"`,
    `id="${escHtml(id)}"`,
    `type="${type}"`,
    o.name ? `name="${escHtml(o.name)}"` : "",
    `value="${escHtml(o.value)}"`,
    // Un caractère vide garde « :placeholder-shown » exact pour le libellé flottant et le bouton d'effacement.
    `placeholder="${escHtml(placeholder || " ")}"`,
    label ? `aria-label="${escHtml(label)}"` : "",
    max ? `maxlength="${max}"` : "",
    o.required ? `required aria-required="true"` : "",
    cfg.inputMode !== "text" ? `inputmode="${cfg.inputMode}"` : "",
    cfg.autocomplete ? `autocomplete="${escHtml(cfg.autocomplete)}"` : "",
    cfg.autocapitalize !== "none" ? `autocapitalize="${cfg.autocapitalize}"` : `autocapitalize="off"`,
    cfg.enterKeyHint !== "enter" ? `enterkeyhint="${cfg.enterKeyHint}"` : "",
    `spellcheck="${cfg.spellcheck}"`,
    cfg.readOnly || inert ? "readonly" : "",
    cfg.disabled ? "disabled" : "",
    inert ? `tabindex="-1"` : "",
    cfg.suggestions.length ? `role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${escHtml(o.id)}-list"` : "",
    o.controlAttrs || "",
  ].filter(Boolean).join(" ");
  const star = o.required ? `<span class="tf-req" aria-hidden="true"> *</span>` : "";
  const floating = mode === "floating" ? `<label class="tf-float" for="${escHtml(id)}">${o.labelHtml ?? escHtml(label)}${star}</label>` : "";
  const above = mode === "above" ? `<label class="tf-label" for="${escHtml(id)}">${o.labelHtml ?? escHtml(label)}${star}</label>` : "";
  const clear = cfg.clearable && !cfg.readOnly && !cfg.disabled ? `<button type="button" class="tf-clear" data-tf-clear aria-label="Effacer le champ" title="Effacer"${inert ? ` tabindex="-1"` : ""}>×</button>` : "";
  const list = cfg.suggestions.length ? `<ul class="tf-list" id="${escHtml(o.id)}-list" role="listbox" hidden></ul>` : "";
  const counter = cfg.showCounter ? `<small class="tf-counter" data-tf-counter aria-hidden="true">${escHtml(counterText(o.value, max))}</small>` : "";
  const helper = cfg.helper ? `<small class="tf-helper" id="${escHtml(o.id)}-help">${escHtml(cfg.helper)}</small>` : "";
  const foot = helper || counter ? `<div class="tf-foot">${helper}${counter}</div>` : "";
  const classes = [...textFieldClasses(cfg, mode), o.rootClass || ""].filter(Boolean).join(" ");
  const cfgJson = escHtml(JSON.stringify({ ...cfg, suggestions: cfg.suggestions, maxLength: max }));
  return `<div class="${classes}" data-textfield-root data-tf-config="${cfgJson}" style="${textFieldCssVars(cfg, o.style)}${o.rootStyle ? `;${o.rootStyle}` : ""}">`
    + above
    + `<div class="tf-frame">${lead}${cfg.prefix ? `<span class="tf-prefix">${escHtml(cfg.prefix)}</span>` : ""}`
    + `<div class="tf-field"><input ${attrs}>${floating}${clear}${list}<small class="validation-message" data-validation-message aria-live="polite" hidden></small></div>`
    + `${cfg.suffix ? `<span class="tf-suffix">${escHtml(cfg.suffix)}</span>` : ""}${trail}</div>`
    + foot
    + `</div>`;
}
