// BERKIOS GRAPHIC Studio — composant « Zone de texte multiligne (TextArea) » à saisie enrichie.
//
// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet
// (`widget.textArea`), nettoie le HTML saisi (liste blanche stricte : le contenu enrichi est
// enregistré dans le projet et rouvert plus tard, il ne doit jamais pouvoir exécuter de code),
// convertit HTML <-> texte brut et calcule le CSS (alignement, orientation, bordures, effets).

export const TEXTAREA_COMPONENT_ID = "input.textarea";

export type TaVAlign = "top" | "middle" | "bottom";
export type TaHAlign = "left" | "center" | "right" | "justify";
/** horizontal ; vertical (colonnes de droite à gauche) ; vertical (colonnes de gauche à droite) ; texte lu de bas en haut. */
export type TaOrientation = "horizontal" | "vertical-rl" | "vertical-lr" | "bottom-up";
export type TaDirection = "ltr" | "rtl" | "auto";
export type TaScroll = "auto" | "always" | "hidden";
export type TaTabMode = "tab" | "spaces" | "focus";
export type TaResize = "none" | "vertical" | "both";
export type TaBorderStyle = "none" | "solid" | "dashed" | "dotted" | "double" | "groove" | "ridge";
export type TaTextEffect = "none" | "shadow" | "glow" | "outline" | "emboss" | "engrave" | "neon";
export type TaBoxEffect = "none" | "shadow" | "inset" | "glow";

export interface TextAreaConfig {
  /** Saisie enrichie (gras, italique, surlignage…) ; sinon texte brut. */
  rich: boolean;
  /** Contenu initial enrichi (HTML nettoyé). */
  html: string;
  /** Barre d'outils de mise en forme (saisie enrichie uniquement). */
  toolbar: boolean;
  placeholder: string;
  readOnly: boolean;
  spellcheck: boolean;
  /** 0 = illimité. */
  maxLength: number;
  vAlign: TaVAlign;
  hAlign: TaHAlign;
  orientation: TaOrientation;
  direction: TaDirection;
  scroll: TaScroll;
  /** Barre de défilement fine. */
  scrollThin: boolean;
  /** Retour à la ligne automatique ; sinon défilement horizontal. */
  wrap: boolean;
  tabMode: TaTabMode;
  tabSize: number;
  resize: TaResize;
  lineHeight: number;
  letterSpacing: number;
  padding: number;
  borderStyle: TaBorderStyle;
  borderWidth: number;
  borderColor: string;
  /** Côtés dessinés : lettres t, r, b, l (ex. « trbl » = tous, « b » = soulignement seul). */
  borderSides: string;
  borderRadius: number;
  textEffect: TaTextEffect;
  boxEffect: TaBoxEffect;
  effectColor: string;
  /** Couleur de surlignage proposée par défaut dans la barre d'outils. */
  highlightColor: string;
}

export const TA_V_ALIGNS: readonly TaVAlign[] = ["top", "middle", "bottom"];
export const TA_H_ALIGNS: readonly TaHAlign[] = ["left", "center", "right", "justify"];
export const TA_ORIENTATIONS: readonly TaOrientation[] = ["horizontal", "vertical-rl", "vertical-lr", "bottom-up"];
export const TA_DIRECTIONS: readonly TaDirection[] = ["ltr", "rtl", "auto"];
export const TA_SCROLLS: readonly TaScroll[] = ["auto", "always", "hidden"];
export const TA_TAB_MODES: readonly TaTabMode[] = ["tab", "spaces", "focus"];
export const TA_RESIZES: readonly TaResize[] = ["none", "vertical", "both"];
export const TA_BORDER_STYLES: readonly TaBorderStyle[] = ["none", "solid", "dashed", "dotted", "double", "groove", "ridge"];
export const TA_TEXT_EFFECTS: readonly TaTextEffect[] = ["none", "shadow", "glow", "outline", "emboss", "engrave", "neon"];
export const TA_BOX_EFFECTS: readonly TaBoxEffect[] = ["none", "shadow", "inset", "glow"];

export const TA_LABELS = {
  vAlign: { top: "Haut", middle: "Milieu", bottom: "Bas" },
  hAlign: { left: "Gauche", center: "Centre", right: "Droite", justify: "Justifié" },
  orientation: { horizontal: "Horizontale", "vertical-rl": "Verticale (colonnes de droite à gauche)", "vertical-lr": "Verticale (colonnes de gauche à droite)", "bottom-up": "Pivotée (lue de bas en haut)" },
  direction: { ltr: "Gauche → droite", rtl: "Droite → gauche", auto: "Automatique" },
  scroll: { auto: "Automatique", always: "Toujours visible", hidden: "Masquée (défilement conservé)" },
  tabMode: { tab: "Insère une tabulation", spaces: "Insère des espaces", focus: "Passe au champ suivant" },
  resize: { none: "Non redimensionnable", vertical: "Verticalement", both: "Dans les deux sens" },
  borderStyle: { none: "Aucune", solid: "Continue", dashed: "Tirets", dotted: "Pointillés", double: "Double", groove: "Gravée", ridge: "En relief" },
  textEffect: { none: "Aucun effet", shadow: "Ombre", glow: "Lueur", outline: "Contour", emboss: "Relief", engrave: "Gravure", neon: "Néon" },
  boxEffect: { none: "Aucun", shadow: "Ombre portée", inset: "Ombre intérieure", glow: "Halo" },
} as const;

export const DEFAULT_TEXTAREA: TextAreaConfig = {
  rich: true, html: "", toolbar: true, placeholder: "", readOnly: false, spellcheck: true, maxLength: 0,
  vAlign: "top", hAlign: "left", orientation: "horizontal", direction: "ltr",
  scroll: "auto", scrollThin: false, wrap: true, tabMode: "tab", tabSize: 4, resize: "none",
  lineHeight: 1.4, letterSpacing: 0, padding: 8,
  borderStyle: "solid", borderWidth: 1, borderColor: "#98a2b3", borderSides: "trbl", borderRadius: 6,
  textEffect: "none", boxEffect: "none", effectColor: "#2563eb", highlightColor: "#fff59d",
};

export function defaultTextAreaConfig(): TextAreaConfig { return { ...DEFAULT_TEXTAREA }; }

/** Vrai pour un composant TextArea du catalogue (identifiant stable ou ancien libellé). */
export function isTextAreaComponent(w: { componentId?: string; catalogType?: string }): boolean {
  return w.componentId === TEXTAREA_COMPONENT_ID || /textarea|zone de texte multiligne/i.test(w.catalogType || "");
}

// ───────────────────────── Validation de la configuration ─────────────────────────

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback);
const int = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const dec = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const hex = (v: unknown, fallback: string): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);

/** Normalise une configuration reçue d'un fichier projet (valeurs inconnues ou hors limites remplacées par les défauts). */
export function normalizeTextAreaConfig(raw: unknown): TextAreaConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_TEXTAREA;
  const sides = typeof r.borderSides === "string" ? [...new Set(r.borderSides.toLowerCase().split("").filter((c) => "trbl".includes(c)))].sort((a, b) => "trbl".indexOf(a) - "trbl".indexOf(b)).join("") : d.borderSides;
  return {
    rich: bool(r.rich, d.rich),
    html: typeof r.html === "string" ? sanitizeRichHtml(r.html.slice(0, 200_000)) : "",
    toolbar: bool(r.toolbar, d.toolbar),
    placeholder: typeof r.placeholder === "string" ? r.placeholder.slice(0, 200) : "",
    readOnly: bool(r.readOnly, d.readOnly),
    spellcheck: bool(r.spellcheck, d.spellcheck),
    maxLength: int(r.maxLength, 0, 1_000_000, d.maxLength),
    vAlign: oneOf(r.vAlign, TA_V_ALIGNS, d.vAlign),
    hAlign: oneOf(r.hAlign, TA_H_ALIGNS, d.hAlign),
    orientation: oneOf(r.orientation, TA_ORIENTATIONS, d.orientation),
    direction: oneOf(r.direction, TA_DIRECTIONS, d.direction),
    scroll: oneOf(r.scroll, TA_SCROLLS, d.scroll),
    scrollThin: bool(r.scrollThin, d.scrollThin),
    wrap: bool(r.wrap, d.wrap),
    tabMode: oneOf(r.tabMode, TA_TAB_MODES, d.tabMode),
    tabSize: int(r.tabSize, 1, 16, d.tabSize),
    resize: oneOf(r.resize, TA_RESIZES, d.resize),
    lineHeight: dec(r.lineHeight, 1, 3, d.lineHeight),
    letterSpacing: dec(r.letterSpacing, -2, 12, d.letterSpacing),
    padding: int(r.padding, 0, 48, d.padding),
    borderStyle: oneOf(r.borderStyle, TA_BORDER_STYLES, d.borderStyle),
    borderWidth: int(r.borderWidth, 0, 12, d.borderWidth),
    borderColor: hex(r.borderColor, d.borderColor),
    borderSides: sides,
    borderRadius: int(r.borderRadius, 0, 60, d.borderRadius),
    textEffect: oneOf(r.textEffect, TA_TEXT_EFFECTS, d.textEffect),
    boxEffect: oneOf(r.boxEffect, TA_BOX_EFFECTS, d.boxEffect),
    effectColor: hex(r.effectColor, d.effectColor),
    highlightColor: hex(r.highlightColor, d.highlightColor),
  };
}

/** Configuration effective d'un composant : celle enregistrée, ou les valeurs par défaut pour un ancien projet. */
export function textAreaConfigOf(w: { textArea?: unknown }): TextAreaConfig {
  return w.textArea ? normalizeTextAreaConfig(w.textArea) : defaultTextAreaConfig();
}

// ───────────────────────── HTML : liste blanche stricte ─────────────────────────

const ALLOWED_TAGS = new Set(["b", "strong", "i", "em", "u", "s", "strike", "del", "mark", "span", "br", "div", "p", "ul", "ol", "li", "sub", "sup"]);
const VOID_TAGS = new Set(["br"]);
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "template", "noscript", "svg", "math", "head", "title", "textarea", "select", "option", "button", "form", "link", "meta"]);
const STYLE_TAGS = new Set(["span", "mark", "div", "p", "li", "ul", "ol"]);

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const LENGTH = /^-?(\d{1,3}(\.\d{1,3})?|\.\d{1,3})(px|pt|cm|mm|in|em|rem|%)?$/;
const SAFE_LIST = /^[#a-z0-9.,%()\s-]{1,200}$/i;
const FORBIDDEN_VALUE = /url\s*\(|expression|javascript|@import|\\|\/\*|<|>/i;

/** Valide une déclaration CSS : renvoie la déclaration réécrite ou null. */
function cleanDeclaration(prop: string, value: string): string | null {
  const p = prop.trim().toLowerCase();
  const v = value.trim().replace(/\s+/g, " ");
  if (!v || v.length > 200 || FORBIDDEN_VALUE.test(v)) return null;
  switch (p) {
    case "color": case "background-color": case "text-decoration-color": return COLOR.test(v) ? `${p}:${v}` : null;
    case "background": return COLOR.test(v) ? `background-color:${v}` : null;
    case "font-size":
      return /^(xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large)$/i.test(v) || (LENGTH.test(v) && parseFloat(v) > 0 && parseFloat(v) <= 400) ? `${p}:${v}` : null;
    case "font-weight": return /^(normal|bold|bolder|lighter|[1-9]00)$/i.test(v) ? `${p}:${v}` : null;
    case "font-style": return /^(normal|italic|oblique)$/i.test(v) ? `${p}:${v}` : null;
    case "text-decoration": case "text-decoration-line":
      return /^(none|(underline|line-through|overline)( (underline|line-through|overline))*)$/i.test(v) ? `text-decoration-line:${v}` : null;
    case "text-align": return /^(left|right|center|justify|start|end)$/i.test(v) ? `${p}:${v}` : null;
    case "vertical-align": return /^(baseline|sub|super)$/i.test(v) ? `${p}:${v}` : null;
    case "letter-spacing": case "line-height": return LENGTH.test(v) ? `${p}:${v}` : null;
    // Mise en forme par paragraphe (retraits et espacements).
    case "text-indent": case "margin-left": case "margin-right": case "margin-top": case "margin-bottom":
      return LENGTH.test(v) ? `${p}:${v}` : null;
    case "font-family": { const f = v.replace(/"/g, "'"); return /^[A-Za-z0-9 ,'_-]{1,80}$/.test(f) ? `${p}:${f}` : null; }
    case "text-shadow": case "-webkit-text-stroke": case "text-stroke": case "paint-order":
      return SAFE_LIST.test(v) ? `${p === "text-stroke" ? "-webkit-text-stroke" : p}:${v}` : null;
    default: return null;
  }
}

function cleanStyle(style: string): string {
  const out: string[] = [];
  for (const decl of style.split(";")) {
    const i = decl.indexOf(":");
    if (i < 1) continue;
    const prop = decl.slice(0, i).trim().toLowerCase(), value = decl.slice(i + 1).trim();
    if (prop === "margin") {
      // Forme courte (collage depuis Word) : haut droite bas gauche.
      const [t, r = t, b = t, l = r] = value.split(/\s+/);
      for (const [side, v] of [["top", t], ["right", r], ["bottom", b], ["left", l]]) {
        const clean = cleanDeclaration(`margin-${side}`, v ?? "");
        if (clean) out.push(clean);
      }
      continue;
    }
    const clean = cleanDeclaration(prop, value);
    if (clean) out.push(clean);
  }
  return out.join(";");
}

function escText(s: string): string {
  // Conserve les entités déjà présentes (&amp; &lt; &#39;…), échappe tout le reste.
  return s.replace(/&(?!(?:[a-z]{2,8}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Nettoie un HTML de saisie enrichie : balises et styles de la liste blanche uniquement, aucun attribut dangereux. */
export function sanitizeRichHtml(html: string): string {
  const input = String(html ?? "");
  const out: string[] = [];
  const stack: string[] = [];
  let dropUntil: string | null = null;
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    const token = m[0];
    if (token.startsWith("<!--")) continue;
    if (m[2] === undefined) { if (!dropUntil) out.push(token === "<" ? "&lt;" : escText(token)); continue; }
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (dropUntil) { if (closing && tag === dropUntil) dropUntil = null; continue; }
    if (DROP_WITH_CONTENT.has(tag)) { if (!closing && !/\/\s*$/.test(m[3] || "")) dropUntil = tag; continue; }
    if (!ALLOWED_TAGS.has(tag)) continue; // balise inconnue : on garde son contenu texte
    if (closing) {
      if (VOID_TAGS.has(tag)) continue;
      const at = stack.lastIndexOf(tag);
      if (at < 0) continue;
      while (stack.length > at) out.push(`</${stack.pop()}>`);
      continue;
    }
    if (VOID_TAGS.has(tag)) { out.push("<br>"); continue; }
    let attrs = "";
    if (STYLE_TAGS.has(tag)) {
      const sm = /(?:^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3] || "");
      const style = sm ? cleanStyle((sm[1] ?? sm[2] ?? "").replace(/&quot;/g, "'").replace(/&amp;/g, "&")) : "";
      if (style) attrs = ` style="${style}"`;
    }
    if (stack.length >= 60) continue; // profondeur bornée
    stack.push(tag);
    out.push(`<${tag}${attrs}>`);
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join("");
}

// ───────────────────────── HTML <-> texte brut ─────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[name.toLowerCase()] ?? all;
  });
}

/** Texte brut d'un contenu enrichi : <br> et fins de blocs deviennent des retours à la ligne. */
export function htmlToPlainText(html: string): string {
  // Un <br> en fin de bloc n'est qu'un repère de curseur (Chrome) : il ne crée pas de ligne.
  const src = String(html ?? "").replace(/<br\s*\/?>(?=\s*<\/(?:div|p|li)>)/gi, "");
  let out = "";
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>|[^<]+|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[2] === undefined) { out += decodeEntities(m[0]); continue; }
    const tag = m[2].toLowerCase(), closing = m[1] === "/";
    if (tag === "br") { out += "\n"; continue; }
    if (tag === "div" || tag === "p" || tag === "li") {
      if (closing) out += "\n";
      else if (out.length && !out.endsWith("\n")) out += "\n";
    }
  }
  return out.replace(/\n$/, "");
}

/** Contenu enrichi équivalent à un texte brut (échappé ; retours à la ligne en <br>). */
export function plainTextToHtml(text: string): string {
  return String(text ?? "").replace(/\r\n?/g, "\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
}

// ───────────────────────── Effets ─────────────────────────

/** Déclarations CSS d'un effet de texte (aussi utilisées pour l'effet appliqué à une sélection). */
export function textEffectCss(effect: TaTextEffect, color: string): string {
  const c = hex(color, DEFAULT_TEXTAREA.effectColor);
  switch (effect) {
    case "shadow": return "text-shadow:1px 1px 2px rgba(0,0,0,.45)";
    case "glow": return `text-shadow:0 0 6px ${c},0 0 14px ${c}`;
    case "outline": return `-webkit-text-stroke:1px ${c};paint-order:stroke fill`;
    case "emboss": return "text-shadow:1px 1px 0 rgba(255,255,255,.85),-1px -1px 0 rgba(0,0,0,.35)";
    case "engrave": return "text-shadow:-1px -1px 0 rgba(255,255,255,.6),1px 1px 0 rgba(0,0,0,.4)";
    case "neon": return `text-shadow:0 0 4px #fff,0 0 10px ${c},0 0 20px ${c},0 0 32px ${c}`;
    default: return "";
  }
}

/** Effet sur la sélection : « Aucun effet » doit annuler un effet déjà posé. */
export function selectionEffectCss(effect: TaTextEffect, color: string): string {
  return effect === "none" ? "text-shadow:none;-webkit-text-stroke:0" : textEffectCss(effect, color);
}

export function boxEffectCss(effect: TaBoxEffect, color: string): string {
  const c = hex(color, DEFAULT_TEXTAREA.effectColor);
  switch (effect) {
    case "shadow": return "box-shadow:0 4px 14px rgba(0,0,0,.18)";
    case "inset": return "box-shadow:inset 0 2px 6px rgba(0,0,0,.22)";
    case "glow": return `box-shadow:0 0 0 3px color-mix(in srgb,${c} 35%,transparent),0 0 14px color-mix(in srgb,${c} 55%,transparent)`;
    default: return "";
  }
}

// ───────────────────────── Mise en page ─────────────────────────

export interface TextAreaLayout {
  /** Cadre extérieur : bordures, rayon, effet de boîte. */
  frame: string;
  /** Zone défilante : barre de défilement, sens d'écriture, placement du bloc. */
  scroll: string;
  /** Éditeur : alignement, interligne, effets de texte, tabulations. */
  editor: string;
  /** Classes utiles au CSS (barre masquée, fine, orientation…). */
  classes: string[];
}

const SIDE_PROP: Record<string, string> = { t: "top", r: "right", b: "bottom", l: "left" };

/**
 * Calcule le CSS du composant.
 * Horizontal : « alignement vertical » place le bloc de texte dans la hauteur, « alignement horizontal » règle text-align.
 * Vertical / pivoté : la ligne de texte court dans la hauteur — « haut/milieu/bas » règle alors l'alignement
 * le long de la ligne et « gauche/centre/droite » place les colonnes de texte dans la largeur.
 */
export function textAreaLayout(cfg: TextAreaConfig): TextAreaLayout {
  const classes = ["ta-scroll-" + cfg.scroll];
  if (cfg.scrollThin) classes.push("ta-thin");
  const horizontal = cfg.orientation === "horizontal";

  // Cadre
  const frame: string[] = [];
  const sides = cfg.borderStyle === "none" || cfg.borderWidth === 0 ? "" : cfg.borderSides;
  frame.push("border:0");
  for (const s of sides) frame.push(`border-${SIDE_PROP[s]}:${cfg.borderWidth}px ${cfg.borderStyle} ${cfg.borderColor}`);
  frame.push(`border-radius:${cfg.borderRadius}px`);
  const boxFx = boxEffectCss(cfg.boxEffect, cfg.effectColor);
  if (boxFx) frame.push(boxFx);

  // Zone défilante
  const scroll: string[] = ["display:flex", "flex-direction:column"];
  const overflowY = cfg.scroll === "always" ? "scroll" : "auto";
  const overflowX = cfg.wrap ? "hidden" : cfg.scroll === "always" ? "scroll" : "auto";
  const writing = horizontal ? "horizontal-tb" : cfg.orientation === "vertical-rl" ? "vertical-rl" : cfg.orientation === "vertical-lr" ? "vertical-lr" : "sideways-lr";
  scroll.push(`writing-mode:${writing}`);
  scroll.push(horizontal ? `overflow-y:${overflowY};overflow-x:${overflowX}` : `overflow-x:${cfg.scroll === "always" ? "scroll" : "auto"};overflow-y:${cfg.wrap ? "hidden" : "auto"}`);

  // Éditeur
  const editor: string[] = [];
  const margins: string[] = [];
  let textAlign: string;
  if (horizontal) {
    margins.push(cfg.vAlign === "top" ? "margin-block-end:auto" : cfg.vAlign === "bottom" ? "margin-block-start:auto" : "margin-block:auto");
    textAlign = cfg.hAlign;
    editor.push("inline-size:100%");
  } else {
    // Le long de la ligne (axe vertical) : haut/milieu/bas. Pour « bas → haut », le début de ligne est en bas.
    const flipped = cfg.orientation === "bottom-up";
    textAlign = cfg.vAlign === "middle" ? "center" : (cfg.vAlign === "top") !== flipped ? "start" : "end";
    // Dans la largeur : les colonnes démarrent à droite (vertical-rl) ou à gauche (vertical-lr, bas → haut).
    const startIsRight = cfg.orientation === "vertical-rl";
    if (cfg.hAlign === "center" || cfg.hAlign === "justify") margins.push("margin-block:auto");
    else if ((cfg.hAlign === "right") === startIsRight) margins.push("margin-block-end:auto"); // le bloc reste au début
    else margins.push("margin-block-start:auto");
    editor.push("block-size:auto", "flex:1 1 auto", "min-block-size:1.5em");
    if (cfg.hAlign === "justify") textAlign = "justify";
  }
  editor.push(...margins, `text-align:${textAlign}`);
  editor.push(`direction:${cfg.direction === "auto" ? "ltr" : cfg.direction}`);
  if (cfg.direction === "auto") editor.push("unicode-bidi:plaintext");
  editor.push(`line-height:${cfg.lineHeight}`, `letter-spacing:${cfg.letterSpacing}px`, `padding:${cfg.padding}px`, `tab-size:${cfg.tabSize}`);
  editor.push(cfg.wrap ? "white-space:pre-wrap;overflow-wrap:anywhere" : "white-space:pre");
  const textFx = textEffectCss(cfg.textEffect, cfg.effectColor);
  if (textFx) editor.push(textFx);
  editor.push("box-sizing:border-box", "outline:none");

  return { frame: frame.join(";"), scroll: scroll.join(";"), editor: editor.join(";"), classes };
}

/** Attribut `resize` du cadre. */
export function frameResizeCss(cfg: TextAreaConfig): string {
  return cfg.resize === "none" ? "" : `resize:${cfg.resize};overflow:hidden`;
}

// ───────────────────────── Aide à la saisie ─────────────────────────

/** Texte inséré par la touche Tab, ou null si la touche doit garder son rôle (passer au champ suivant). */
export function tabInsertion(cfg: Pick<TextAreaConfig, "tabMode" | "tabSize">): string | null {
  if (cfg.tabMode === "tab") return "\t";
  if (cfg.tabMode === "spaces") return " ".repeat(cfg.tabSize);
  return null;
}

/** Tronque un texte inséré pour respecter la longueur maximale (0 = illimité). */
export function clampInsertion(current: number, inserted: string, selected: number, maxLength: number): string {
  if (maxLength <= 0) return inserted;
  const room = Math.max(0, maxLength - (current - selected));
  return [...inserted].slice(0, room).join("");
}
