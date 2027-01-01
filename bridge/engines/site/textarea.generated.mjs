// FICHIER GÉNÉRÉ par scripts/generate-site-textarea.mjs depuis studio/src/model/textarea.ts — ne pas modifier à la main.
// BERKIOS GRAPHIC Studio — composant « Zone de texte multiligne (TextArea) » à saisie enrichie.
//
// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet
// (`widget.textArea`), nettoie le HTML saisi (liste blanche stricte : le contenu enrichi est
// enregistré dans le projet et rouvert plus tard, il ne doit jamais pouvoir exécuter de code),
// convertit HTML <-> texte brut et calcule le CSS (alignement, orientation, bordures, effets).

export const TEXTAREA_COMPONENT_ID = "input.textarea";

                                                   
                                                               
/** horizontal ; vertical (colonnes de droite à gauche) ; vertical (colonnes de gauche à droite) ; texte lu de bas en haut. */
                                                                                       
                                                 
                                                    
                                                   
                                                    
                                                                                                   
                                                                                                  
                                                               

                                 
                                                                          
                
                                                
               
                                                                      
                   
                      
                    
                      
                      
                    
                   
                   
                             
                         
                   
                                  
                      
                                                                     
                
                     
                  
                   
                     
                        
                  
                             
                      
                      
                                                                                              
                      
                       
                           
                         
                      
                                                                          
                         
 

export const TA_V_ALIGNS                      = ["top", "middle", "bottom"];
export const TA_H_ALIGNS                      = ["left", "center", "right", "justify"];
export const TA_ORIENTATIONS                           = ["horizontal", "vertical-rl", "vertical-lr", "bottom-up"];
export const TA_DIRECTIONS                         = ["ltr", "rtl", "auto"];
export const TA_SCROLLS                      = ["auto", "always", "hidden"];
export const TA_TAB_MODES                       = ["tab", "spaces", "focus"];
export const TA_RESIZES                      = ["none", "vertical", "both"];
export const TA_BORDER_STYLES                           = ["none", "solid", "dashed", "dotted", "double", "groove", "ridge"];
export const TA_TEXT_EFFECTS                          = ["none", "shadow", "glow", "outline", "emboss", "engrave", "neon"];
export const TA_BOX_EFFECTS                         = ["none", "shadow", "inset", "glow"];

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
}         ;

export const DEFAULT_TEXTAREA                 = {
  rich: true, html: "", toolbar: true, placeholder: "", readOnly: false, spellcheck: true, maxLength: 0,
  vAlign: "top", hAlign: "left", orientation: "horizontal", direction: "ltr",
  scroll: "auto", scrollThin: false, wrap: true, tabMode: "tab", tabSize: 4, resize: "none",
  lineHeight: 1.4, letterSpacing: 0, padding: 8,
  borderStyle: "solid", borderWidth: 1, borderColor: "#98a2b3", borderSides: "trbl", borderRadius: 6,
  textEffect: "none", boxEffect: "none", effectColor: "#2563eb", highlightColor: "#fff59d",
};

export function defaultTextAreaConfig()                 { return { ...DEFAULT_TEXTAREA }; }

/** Vrai pour un composant TextArea du catalogue (identifiant stable ou ancien libellé). */
export function isTextAreaComponent(w                                                )          {
  return w.componentId === TEXTAREA_COMPONENT_ID || /textarea|zone de texte multiligne/i.test(w.catalogType || "");
}

// ───────────────────────── Validation de la configuration ─────────────────────────

const oneOf =                   (v         , list              , fallback   )    => (typeof v === "string" && (list                     ).includes(v) ? (v     ) : fallback);
const int = (v         , min        , max        , fallback        )         => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const dec = (v         , min        , max        , fallback        )         => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);
const bool = (v         , fallback         )          => (typeof v === "boolean" ? v : fallback);
const hex = (v         , fallback        )         => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);

/** Normalise une configuration reçue d'un fichier projet (valeurs inconnues ou hors limites remplacées par les défauts). */
export function normalizeTextAreaConfig(raw         )                 {
  const r = (raw && typeof raw === "object" ? raw : {})                           ;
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
export function textAreaConfigOf(w                        )                 {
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
function cleanDeclaration(prop        , value        )                {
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

function cleanStyle(style        )         {
  const out           = [];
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

function escText(s        )         {
  // Conserve les entités déjà présentes (&amp; &lt; &#39;…), échappe tout le reste.
  return s.replace(/&(?!(?:[a-z]{2,8}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Nettoie un HTML de saisie enrichie : balises et styles de la liste blanche uniquement, aucun attribut dangereux. */
export function sanitizeRichHtml(html        )         {
  const input = String(html ?? "");
  const out           = [];
  const stack           = [];
  let dropUntil                = null;
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</g;
  let m                        ;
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

const ENTITIES                         = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
function decodeEntities(s        )         {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name        ) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[name.toLowerCase()] ?? all;
  });
}

/** Texte brut d'un contenu enrichi : <br> et fins de blocs deviennent des retours à la ligne. */
export function htmlToPlainText(html        )         {
  // Un <br> en fin de bloc n'est qu'un repère de curseur (Chrome) : il ne crée pas de ligne.
  const src = String(html ?? "").replace(/<br\s*\/?>(?=\s*<\/(?:div|p|li)>)/gi, "");
  let out = "";
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>|[^<]+|</g;
  let m                        ;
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
export function plainTextToHtml(text        )         {
  return String(text ?? "").replace(/\r\n?/g, "\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
}

// ───────────────────────── Effets ─────────────────────────

/** Déclarations CSS d'un effet de texte (aussi utilisées pour l'effet appliqué à une sélection). */
export function textEffectCss(effect              , color        )         {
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
export function selectionEffectCss(effect              , color        )         {
  return effect === "none" ? "text-shadow:none;-webkit-text-stroke:0" : textEffectCss(effect, color);
}

export function boxEffectCss(effect             , color        )         {
  const c = hex(color, DEFAULT_TEXTAREA.effectColor);
  switch (effect) {
    case "shadow": return "box-shadow:0 4px 14px rgba(0,0,0,.18)";
    case "inset": return "box-shadow:inset 0 2px 6px rgba(0,0,0,.22)";
    case "glow": return `box-shadow:0 0 0 3px color-mix(in srgb,${c} 35%,transparent),0 0 14px color-mix(in srgb,${c} 55%,transparent)`;
    default: return "";
  }
}

// ───────────────────────── Mise en page ─────────────────────────

                                 
                                                           
                
                                                                                  
                 
                                                                        
                 
                                                                   
                    
 

const SIDE_PROP                         = { t: "top", r: "right", b: "bottom", l: "left" };

/**
 * Calcule le CSS du composant.
 * Horizontal : « alignement vertical » place le bloc de texte dans la hauteur, « alignement horizontal » règle text-align.
 * Vertical / pivoté : la ligne de texte court dans la hauteur — « haut/milieu/bas » règle alors l'alignement
 * le long de la ligne et « gauche/centre/droite » place les colonnes de texte dans la largeur.
 */
export function textAreaLayout(cfg                )                 {
  const classes = ["ta-scroll-" + cfg.scroll];
  if (cfg.scrollThin) classes.push("ta-thin");
  const horizontal = cfg.orientation === "horizontal";

  // Cadre
  const frame           = [];
  const sides = cfg.borderStyle === "none" || cfg.borderWidth === 0 ? "" : cfg.borderSides;
  frame.push("border:0");
  for (const s of sides) frame.push(`border-${SIDE_PROP[s]}:${cfg.borderWidth}px ${cfg.borderStyle} ${cfg.borderColor}`);
  frame.push(`border-radius:${cfg.borderRadius}px`);
  const boxFx = boxEffectCss(cfg.boxEffect, cfg.effectColor);
  if (boxFx) frame.push(boxFx);

  // Zone défilante
  const scroll           = ["display:flex", "flex-direction:column"];
  const overflowY = cfg.scroll === "always" ? "scroll" : "auto";
  const overflowX = cfg.wrap ? "hidden" : cfg.scroll === "always" ? "scroll" : "auto";
  const writing = horizontal ? "horizontal-tb" : cfg.orientation === "vertical-rl" ? "vertical-rl" : cfg.orientation === "vertical-lr" ? "vertical-lr" : "sideways-lr";
  scroll.push(`writing-mode:${writing}`);
  scroll.push(horizontal ? `overflow-y:${overflowY};overflow-x:${overflowX}` : `overflow-x:${cfg.scroll === "always" ? "scroll" : "auto"};overflow-y:${cfg.wrap ? "hidden" : "auto"}`);

  // Éditeur
  const editor           = [];
  const margins           = [];
  let textAlign        ;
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
export function frameResizeCss(cfg                )         {
  return cfg.resize === "none" ? "" : `resize:${cfg.resize};overflow:hidden`;
}

// ───────────────────────── Aide à la saisie ─────────────────────────

/** Texte inséré par la touche Tab, ou null si la touche doit garder son rôle (passer au champ suivant). */
export function tabInsertion(cfg                                             )                {
  if (cfg.tabMode === "tab") return "\t";
  if (cfg.tabMode === "spaces") return " ".repeat(cfg.tabSize);
  return null;
}

/** Tronque un texte inséré pour respecter la longueur maximale (0 = illimité). */
export function clampInsertion(current        , inserted        , selected        , maxLength        )         {
  if (maxLength <= 0) return inserted;
  const room = Math.max(0, maxLength - (current - selected));
  return [...inserted].slice(0, room).join("");
}


const TA_FONT_SIZES = [12, 14, 16, 18, 24, 32, 48];
const taEsc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));

/** Barre d'outils de mise en forme (saisie enrichie) : construite par le navigateur, jamais écrite dans la page statique. */
export function textAreaToolbarMarkup(cfg) {
  const b = (cmd, label, title) => `<button type="button" class="ta-btn" data-ta-cmd="${cmd}" title="${taEsc(title)}" aria-label="${taEsc(title)}" aria-pressed="false">${label}</button>`;
  return `<div class="ta-toolbar" role="toolbar" aria-label="Mise en forme du texte">
    ${b("bold", "<b>G</b>", "Gras (Ctrl+B)")}${b("italic", "<i>I</i>", "Italique (Ctrl+I)")}${b("underline", "<u>S</u>", "Souligné (Ctrl+U)")}${b("strikeThrough", "<s>B</s>", "Barré")}
    <span class="ta-sep"></span>
    ${b("highlight", '<span class="ta-hl">ab</span>', "Surligner la sélection")}<input type="color" class="ta-color" data-ta-hl value="${cfg.highlightColor}" title="Couleur de surlignage" aria-label="Couleur de surlignage">
    ${b("foreColor", '<span class="ta-fc">A</span>', "Appliquer la couleur de texte")}<input type="color" class="ta-color" data-ta-fc value="#dc2626" title="Couleur du texte" aria-label="Couleur du texte">
    <span class="ta-sep"></span>
    <select class="ta-select" data-ta-size title="Taille du texte" aria-label="Taille du texte"><option value="">Taille</option>${TA_FONT_SIZES.map((s) => `<option value="${s}">${s}</option>`).join("")}</select>
    <select class="ta-select" data-ta-effect title="Effet sur la sélection" aria-label="Effet sur la sélection"><option value="">Effet</option>${TA_TEXT_EFFECTS.map((e) => `<option value="${e}">${TA_LABELS.textEffect[e]}</option>`).join("")}</select>
    <span class="ta-sep"></span>
    ${b("justifyLeft", "⇤", "Aligner à gauche")}${b("justifyCenter", "↔", "Centrer")}${b("justifyRight", "⇥", "Aligner à droite")}${b("justifyFull", "☰", "Justifier")}
    <span class="ta-sep"></span>
    ${b("insertUnorderedList", "•", "Liste à puces")}${b("insertOrderedList", "1.", "Liste numérotée")}
    <span class="ta-sep"></span>
    ${b("undo", "↶", "Annuler (Ctrl+Z)")}${b("redo", "↷", "Rétablir (Ctrl+Y)")}${b("removeFormat", "✕", "Effacer la mise en forme")}
  </div>`;
}

/** Contenu initial publié : HTML nettoyé (saisie enrichie) ou texte brut échappé. */
export function textAreaInitialHtml(cfg) {
  return cfg.rich ? sanitizeRichHtml(cfg.html) : plainTextToHtml(htmlToPlainText(cfg.html));
}


/** Script à publier (textarea.js) : le même code que le Studio + l'activation des zones de texte de la page. */
export const TEXTAREA_CLIENT_JS = "/* BERKIOS GRAPHIC — zones de texte multiligne (TextArea) du site web (généré). */\n(function () {\n\"use strict\";\n// BERKIOS GRAPHIC Studio — composant « Zone de texte multiligne (TextArea) » à saisie enrichie.\n//\n// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet\n// (`widget.textArea`), nettoie le HTML saisi (liste blanche stricte : le contenu enrichi est\n// enregistré dans le projet et rouvert plus tard, il ne doit jamais pouvoir exécuter de code),\n// convertit HTML <-> texte brut et calcule le CSS (alignement, orientation, bordures, effets).\n\nconst TEXTAREA_COMPONENT_ID = \"input.textarea\";\n\n                                                   \n                                                               \n/** horizontal ; vertical (colonnes de droite à gauche) ; vertical (colonnes de gauche à droite) ; texte lu de bas en haut. */\n                                                                                       \n                                                 \n                                                    \n                                                   \n                                                    \n                                                                                                   \n                                                                                                  \n                                                               \n\n                                 \n                                                                          \n                \n                                                \n               \n                                                                      \n                   \n                      \n                    \n                      \n                      \n                    \n                   \n                   \n                             \n                         \n                   \n                                  \n                      \n                                                                     \n                \n                     \n                  \n                   \n                     \n                        \n                  \n                             \n                      \n                      \n                                                                                              \n                      \n                       \n                           \n                         \n                      \n                                                                          \n                         \n \n\nconst TA_V_ALIGNS                      = [\"top\", \"middle\", \"bottom\"];\nconst TA_H_ALIGNS                      = [\"left\", \"center\", \"right\", \"justify\"];\nconst TA_ORIENTATIONS                           = [\"horizontal\", \"vertical-rl\", \"vertical-lr\", \"bottom-up\"];\nconst TA_DIRECTIONS                         = [\"ltr\", \"rtl\", \"auto\"];\nconst TA_SCROLLS                      = [\"auto\", \"always\", \"hidden\"];\nconst TA_TAB_MODES                       = [\"tab\", \"spaces\", \"focus\"];\nconst TA_RESIZES                      = [\"none\", \"vertical\", \"both\"];\nconst TA_BORDER_STYLES                           = [\"none\", \"solid\", \"dashed\", \"dotted\", \"double\", \"groove\", \"ridge\"];\nconst TA_TEXT_EFFECTS                          = [\"none\", \"shadow\", \"glow\", \"outline\", \"emboss\", \"engrave\", \"neon\"];\nconst TA_BOX_EFFECTS                         = [\"none\", \"shadow\", \"inset\", \"glow\"];\n\nconst TA_LABELS = {\n  vAlign: { top: \"Haut\", middle: \"Milieu\", bottom: \"Bas\" },\n  hAlign: { left: \"Gauche\", center: \"Centre\", right: \"Droite\", justify: \"Justifié\" },\n  orientation: { horizontal: \"Horizontale\", \"vertical-rl\": \"Verticale (colonnes de droite à gauche)\", \"vertical-lr\": \"Verticale (colonnes de gauche à droite)\", \"bottom-up\": \"Pivotée (lue de bas en haut)\" },\n  direction: { ltr: \"Gauche → droite\", rtl: \"Droite → gauche\", auto: \"Automatique\" },\n  scroll: { auto: \"Automatique\", always: \"Toujours visible\", hidden: \"Masquée (défilement conservé)\" },\n  tabMode: { tab: \"Insère une tabulation\", spaces: \"Insère des espaces\", focus: \"Passe au champ suivant\" },\n  resize: { none: \"Non redimensionnable\", vertical: \"Verticalement\", both: \"Dans les deux sens\" },\n  borderStyle: { none: \"Aucune\", solid: \"Continue\", dashed: \"Tirets\", dotted: \"Pointillés\", double: \"Double\", groove: \"Gravée\", ridge: \"En relief\" },\n  textEffect: { none: \"Aucun effet\", shadow: \"Ombre\", glow: \"Lueur\", outline: \"Contour\", emboss: \"Relief\", engrave: \"Gravure\", neon: \"Néon\" },\n  boxEffect: { none: \"Aucun\", shadow: \"Ombre portée\", inset: \"Ombre intérieure\", glow: \"Halo\" },\n}         ;\n\nconst DEFAULT_TEXTAREA                 = {\n  rich: true, html: \"\", toolbar: true, placeholder: \"\", readOnly: false, spellcheck: true, maxLength: 0,\n  vAlign: \"top\", hAlign: \"left\", orientation: \"horizontal\", direction: \"ltr\",\n  scroll: \"auto\", scrollThin: false, wrap: true, tabMode: \"tab\", tabSize: 4, resize: \"none\",\n  lineHeight: 1.4, letterSpacing: 0, padding: 8,\n  borderStyle: \"solid\", borderWidth: 1, borderColor: \"#98a2b3\", borderSides: \"trbl\", borderRadius: 6,\n  textEffect: \"none\", boxEffect: \"none\", effectColor: \"#2563eb\", highlightColor: \"#fff59d\",\n};\n\nfunction defaultTextAreaConfig()                 { return { ...DEFAULT_TEXTAREA }; }\n\n/** Vrai pour un composant TextArea du catalogue (identifiant stable ou ancien libellé). */\nfunction isTextAreaComponent(w                                                )          {\n  return w.componentId === TEXTAREA_COMPONENT_ID || /textarea|zone de texte multiligne/i.test(w.catalogType || \"\");\n}\n\n// ───────────────────────── Validation de la configuration ─────────────────────────\n\nconst oneOf =                   (v         , list              , fallback   )    => (typeof v === \"string\" && (list                     ).includes(v) ? (v     ) : fallback);\nconst int = (v         , min        , max        , fallback        )         => (typeof v === \"number\" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);\nconst dec = (v         , min        , max        , fallback        )         => (typeof v === \"number\" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);\nconst bool = (v         , fallback         )          => (typeof v === \"boolean\" ? v : fallback);\nconst hex = (v         , fallback        )         => (typeof v === \"string\" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);\n\n/** Normalise une configuration reçue d'un fichier projet (valeurs inconnues ou hors limites remplacées par les défauts). */\nfunction normalizeTextAreaConfig(raw         )                 {\n  const r = (raw && typeof raw === \"object\" ? raw : {})                           ;\n  const d = DEFAULT_TEXTAREA;\n  const sides = typeof r.borderSides === \"string\" ? [...new Set(r.borderSides.toLowerCase().split(\"\").filter((c) => \"trbl\".includes(c)))].sort((a, b) => \"trbl\".indexOf(a) - \"trbl\".indexOf(b)).join(\"\") : d.borderSides;\n  return {\n    rich: bool(r.rich, d.rich),\n    html: typeof r.html === \"string\" ? sanitizeRichHtml(r.html.slice(0, 200_000)) : \"\",\n    toolbar: bool(r.toolbar, d.toolbar),\n    placeholder: typeof r.placeholder === \"string\" ? r.placeholder.slice(0, 200) : \"\",\n    readOnly: bool(r.readOnly, d.readOnly),\n    spellcheck: bool(r.spellcheck, d.spellcheck),\n    maxLength: int(r.maxLength, 0, 1_000_000, d.maxLength),\n    vAlign: oneOf(r.vAlign, TA_V_ALIGNS, d.vAlign),\n    hAlign: oneOf(r.hAlign, TA_H_ALIGNS, d.hAlign),\n    orientation: oneOf(r.orientation, TA_ORIENTATIONS, d.orientation),\n    direction: oneOf(r.direction, TA_DIRECTIONS, d.direction),\n    scroll: oneOf(r.scroll, TA_SCROLLS, d.scroll),\n    scrollThin: bool(r.scrollThin, d.scrollThin),\n    wrap: bool(r.wrap, d.wrap),\n    tabMode: oneOf(r.tabMode, TA_TAB_MODES, d.tabMode),\n    tabSize: int(r.tabSize, 1, 16, d.tabSize),\n    resize: oneOf(r.resize, TA_RESIZES, d.resize),\n    lineHeight: dec(r.lineHeight, 1, 3, d.lineHeight),\n    letterSpacing: dec(r.letterSpacing, -2, 12, d.letterSpacing),\n    padding: int(r.padding, 0, 48, d.padding),\n    borderStyle: oneOf(r.borderStyle, TA_BORDER_STYLES, d.borderStyle),\n    borderWidth: int(r.borderWidth, 0, 12, d.borderWidth),\n    borderColor: hex(r.borderColor, d.borderColor),\n    borderSides: sides,\n    borderRadius: int(r.borderRadius, 0, 60, d.borderRadius),\n    textEffect: oneOf(r.textEffect, TA_TEXT_EFFECTS, d.textEffect),\n    boxEffect: oneOf(r.boxEffect, TA_BOX_EFFECTS, d.boxEffect),\n    effectColor: hex(r.effectColor, d.effectColor),\n    highlightColor: hex(r.highlightColor, d.highlightColor),\n  };\n}\n\n/** Configuration effective d'un composant : celle enregistrée, ou les valeurs par défaut pour un ancien projet. */\nfunction textAreaConfigOf(w                        )                 {\n  return w.textArea ? normalizeTextAreaConfig(w.textArea) : defaultTextAreaConfig();\n}\n\n// ───────────────────────── HTML : liste blanche stricte ─────────────────────────\n\nconst ALLOWED_TAGS = new Set([\"b\", \"strong\", \"i\", \"em\", \"u\", \"s\", \"strike\", \"del\", \"mark\", \"span\", \"br\", \"div\", \"p\", \"ul\", \"ol\", \"li\", \"sub\", \"sup\"]);\nconst VOID_TAGS = new Set([\"br\"]);\nconst DROP_WITH_CONTENT = new Set([\"script\", \"style\", \"iframe\", \"object\", \"embed\", \"template\", \"noscript\", \"svg\", \"math\", \"head\", \"title\", \"textarea\", \"select\", \"option\", \"button\", \"form\", \"link\", \"meta\"]);\nconst STYLE_TAGS = new Set([\"span\", \"mark\", \"div\", \"p\", \"li\", \"ul\", \"ol\"]);\n\nconst COLOR = /^(#[0-9a-f]{3,8}|rgba?\\(\\s*\\d{1,3}(\\.\\d+)?%?\\s*,\\s*\\d{1,3}(\\.\\d+)?%?\\s*,\\s*\\d{1,3}(\\.\\d+)?%?\\s*(,\\s*(0|1|0?\\.\\d+)\\s*)?\\)|[a-z]{3,20})$/i;\nconst LENGTH = /^-?(\\d{1,3}(\\.\\d{1,3})?|\\.\\d{1,3})(px|pt|cm|mm|in|em|rem|%)?$/;\nconst SAFE_LIST = /^[#a-z0-9.,%()\\s-]{1,200}$/i;\nconst FORBIDDEN_VALUE = /url\\s*\\(|expression|javascript|@import|\\\\|\\/\\*|<|>/i;\n\n/** Valide une déclaration CSS : renvoie la déclaration réécrite ou null. */\nfunction cleanDeclaration(prop        , value        )                {\n  const p = prop.trim().toLowerCase();\n  const v = value.trim().replace(/\\s+/g, \" \");\n  if (!v || v.length > 200 || FORBIDDEN_VALUE.test(v)) return null;\n  switch (p) {\n    case \"color\": case \"background-color\": case \"text-decoration-color\": return COLOR.test(v) ? `${p}:${v}` : null;\n    case \"background\": return COLOR.test(v) ? `background-color:${v}` : null;\n    case \"font-size\":\n      return /^(xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large)$/i.test(v) || (LENGTH.test(v) && parseFloat(v) > 0 && parseFloat(v) <= 400) ? `${p}:${v}` : null;\n    case \"font-weight\": return /^(normal|bold|bolder|lighter|[1-9]00)$/i.test(v) ? `${p}:${v}` : null;\n    case \"font-style\": return /^(normal|italic|oblique)$/i.test(v) ? `${p}:${v}` : null;\n    case \"text-decoration\": case \"text-decoration-line\":\n      return /^(none|(underline|line-through|overline)( (underline|line-through|overline))*)$/i.test(v) ? `text-decoration-line:${v}` : null;\n    case \"text-align\": return /^(left|right|center|justify|start|end)$/i.test(v) ? `${p}:${v}` : null;\n    case \"vertical-align\": return /^(baseline|sub|super)$/i.test(v) ? `${p}:${v}` : null;\n    case \"letter-spacing\": case \"line-height\": return LENGTH.test(v) ? `${p}:${v}` : null;\n    // Mise en forme par paragraphe (retraits et espacements).\n    case \"text-indent\": case \"margin-left\": case \"margin-right\": case \"margin-top\": case \"margin-bottom\":\n      return LENGTH.test(v) ? `${p}:${v}` : null;\n    case \"font-family\": { const f = v.replace(/\"/g, \"'\"); return /^[A-Za-z0-9 ,'_-]{1,80}$/.test(f) ? `${p}:${f}` : null; }\n    case \"text-shadow\": case \"-webkit-text-stroke\": case \"text-stroke\": case \"paint-order\":\n      return SAFE_LIST.test(v) ? `${p === \"text-stroke\" ? \"-webkit-text-stroke\" : p}:${v}` : null;\n    default: return null;\n  }\n}\n\nfunction cleanStyle(style        )         {\n  const out           = [];\n  for (const decl of style.split(\";\")) {\n    const i = decl.indexOf(\":\");\n    if (i < 1) continue;\n    const prop = decl.slice(0, i).trim().toLowerCase(), value = decl.slice(i + 1).trim();\n    if (prop === \"margin\") {\n      // Forme courte (collage depuis Word) : haut droite bas gauche.\n      const [t, r = t, b = t, l = r] = value.split(/\\s+/);\n      for (const [side, v] of [[\"top\", t], [\"right\", r], [\"bottom\", b], [\"left\", l]]) {\n        const clean = cleanDeclaration(`margin-${side}`, v ?? \"\");\n        if (clean) out.push(clean);\n      }\n      continue;\n    }\n    const clean = cleanDeclaration(prop, value);\n    if (clean) out.push(clean);\n  }\n  return out.join(\";\");\n}\n\nfunction escText(s        )         {\n  // Conserve les entités déjà présentes (&amp; &lt; &#39;…), échappe tout le reste.\n  return s.replace(/&(?!(?:[a-z]{2,8}|#\\d{1,7}|#x[0-9a-f]{1,6});)/gi, \"&amp;\").replace(/</g, \"&lt;\").replace(/>/g, \"&gt;\");\n}\n\n/** Nettoie un HTML de saisie enrichie : balises et styles de la liste blanche uniquement, aucun attribut dangereux. */\nfunction sanitizeRichHtml(html        )         {\n  const input = String(html ?? \"\");\n  const out           = [];\n  const stack           = [];\n  let dropUntil                = null;\n  const re = /<!--[\\s\\S]*?-->|<(\\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\"[^\"]*\"|'[^']*'|[^'\">])*)>|[^<]+|</g;\n  let m                        ;\n  while ((m = re.exec(input))) {\n    const token = m[0];\n    if (token.startsWith(\"<!--\")) continue;\n    if (m[2] === undefined) { if (!dropUntil) out.push(token === \"<\" ? \"&lt;\" : escText(token)); continue; }\n    const closing = m[1] === \"/\";\n    const tag = m[2].toLowerCase();\n    if (dropUntil) { if (closing && tag === dropUntil) dropUntil = null; continue; }\n    if (DROP_WITH_CONTENT.has(tag)) { if (!closing && !/\\/\\s*$/.test(m[3] || \"\")) dropUntil = tag; continue; }\n    if (!ALLOWED_TAGS.has(tag)) continue; // balise inconnue : on garde son contenu texte\n    if (closing) {\n      if (VOID_TAGS.has(tag)) continue;\n      const at = stack.lastIndexOf(tag);\n      if (at < 0) continue;\n      while (stack.length > at) out.push(`</${stack.pop()}>`);\n      continue;\n    }\n    if (VOID_TAGS.has(tag)) { out.push(\"<br>\"); continue; }\n    let attrs = \"\";\n    if (STYLE_TAGS.has(tag)) {\n      const sm = /(?:^|\\s)style\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')/i.exec(m[3] || \"\");\n      const style = sm ? cleanStyle((sm[1] ?? sm[2] ?? \"\").replace(/&quot;/g, \"'\").replace(/&amp;/g, \"&\")) : \"\";\n      if (style) attrs = ` style=\"${style}\"`;\n    }\n    if (stack.length >= 60) continue; // profondeur bornée\n    stack.push(tag);\n    out.push(`<${tag}${attrs}>`);\n  }\n  while (stack.length) out.push(`</${stack.pop()}>`);\n  return out.join(\"\");\n}\n\n// ───────────────────────── HTML <-> texte brut ─────────────────────────\n\nconst ENTITIES                         = { amp: \"&\", lt: \"<\", gt: \">\", quot: \"\\\"\", apos: \"'\", nbsp: \" \" };\nfunction decodeEntities(s        )         {\n  return s.replace(/&(#x[0-9a-f]+|#\\d+|[a-z]+);/gi, (all, name        ) => {\n    if (name[0] === \"#\") {\n      const code = name[1].toLowerCase() === \"x\" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);\n      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;\n    }\n    return ENTITIES[name.toLowerCase()] ?? all;\n  });\n}\n\n/** Texte brut d'un contenu enrichi : <br> et fins de blocs deviennent des retours à la ligne. */\nfunction htmlToPlainText(html        )         {\n  // Un <br> en fin de bloc n'est qu'un repère de curseur (Chrome) : il ne crée pas de ligne.\n  const src = String(html ?? \"\").replace(/<br\\s*\\/?>(?=\\s*<\\/(?:div|p|li)>)/gi, \"\");\n  let out = \"\";\n  const re = /<(\\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>|[^<]+|</g;\n  let m                        ;\n  while ((m = re.exec(src))) {\n    if (m[2] === undefined) { out += decodeEntities(m[0]); continue; }\n    const tag = m[2].toLowerCase(), closing = m[1] === \"/\";\n    if (tag === \"br\") { out += \"\\n\"; continue; }\n    if (tag === \"div\" || tag === \"p\" || tag === \"li\") {\n      if (closing) out += \"\\n\";\n      else if (out.length && !out.endsWith(\"\\n\")) out += \"\\n\";\n    }\n  }\n  return out.replace(/\\n$/, \"\");\n}\n\n/** Contenu enrichi équivalent à un texte brut (échappé ; retours à la ligne en <br>). */\nfunction plainTextToHtml(text        )         {\n  return String(text ?? \"\").replace(/\\r\\n?/g, \"\\n\").replace(/&/g, \"&amp;\").replace(/</g, \"&lt;\").replace(/>/g, \"&gt;\").replace(/\\n/g, \"<br>\");\n}\n\n// ───────────────────────── Effets ─────────────────────────\n\n/** Déclarations CSS d'un effet de texte (aussi utilisées pour l'effet appliqué à une sélection). */\nfunction textEffectCss(effect              , color        )         {\n  const c = hex(color, DEFAULT_TEXTAREA.effectColor);\n  switch (effect) {\n    case \"shadow\": return \"text-shadow:1px 1px 2px rgba(0,0,0,.45)\";\n    case \"glow\": return `text-shadow:0 0 6px ${c},0 0 14px ${c}`;\n    case \"outline\": return `-webkit-text-stroke:1px ${c};paint-order:stroke fill`;\n    case \"emboss\": return \"text-shadow:1px 1px 0 rgba(255,255,255,.85),-1px -1px 0 rgba(0,0,0,.35)\";\n    case \"engrave\": return \"text-shadow:-1px -1px 0 rgba(255,255,255,.6),1px 1px 0 rgba(0,0,0,.4)\";\n    case \"neon\": return `text-shadow:0 0 4px #fff,0 0 10px ${c},0 0 20px ${c},0 0 32px ${c}`;\n    default: return \"\";\n  }\n}\n\n/** Effet sur la sélection : « Aucun effet » doit annuler un effet déjà posé. */\nfunction selectionEffectCss(effect              , color        )         {\n  return effect === \"none\" ? \"text-shadow:none;-webkit-text-stroke:0\" : textEffectCss(effect, color);\n}\n\nfunction boxEffectCss(effect             , color        )         {\n  const c = hex(color, DEFAULT_TEXTAREA.effectColor);\n  switch (effect) {\n    case \"shadow\": return \"box-shadow:0 4px 14px rgba(0,0,0,.18)\";\n    case \"inset\": return \"box-shadow:inset 0 2px 6px rgba(0,0,0,.22)\";\n    case \"glow\": return `box-shadow:0 0 0 3px color-mix(in srgb,${c} 35%,transparent),0 0 14px color-mix(in srgb,${c} 55%,transparent)`;\n    default: return \"\";\n  }\n}\n\n// ───────────────────────── Mise en page ─────────────────────────\n\n                                 \n                                                           \n                \n                                                                                  \n                 \n                                                                        \n                 \n                                                                   \n                    \n \n\nconst SIDE_PROP                         = { t: \"top\", r: \"right\", b: \"bottom\", l: \"left\" };\n\n/**\n * Calcule le CSS du composant.\n * Horizontal : « alignement vertical » place le bloc de texte dans la hauteur, « alignement horizontal » règle text-align.\n * Vertical / pivoté : la ligne de texte court dans la hauteur — « haut/milieu/bas » règle alors l'alignement\n * le long de la ligne et « gauche/centre/droite » place les colonnes de texte dans la largeur.\n */\nfunction textAreaLayout(cfg                )                 {\n  const classes = [\"ta-scroll-\" + cfg.scroll];\n  if (cfg.scrollThin) classes.push(\"ta-thin\");\n  const horizontal = cfg.orientation === \"horizontal\";\n\n  // Cadre\n  const frame           = [];\n  const sides = cfg.borderStyle === \"none\" || cfg.borderWidth === 0 ? \"\" : cfg.borderSides;\n  frame.push(\"border:0\");\n  for (const s of sides) frame.push(`border-${SIDE_PROP[s]}:${cfg.borderWidth}px ${cfg.borderStyle} ${cfg.borderColor}`);\n  frame.push(`border-radius:${cfg.borderRadius}px`);\n  const boxFx = boxEffectCss(cfg.boxEffect, cfg.effectColor);\n  if (boxFx) frame.push(boxFx);\n\n  // Zone défilante\n  const scroll           = [\"display:flex\", \"flex-direction:column\"];\n  const overflowY = cfg.scroll === \"always\" ? \"scroll\" : \"auto\";\n  const overflowX = cfg.wrap ? \"hidden\" : cfg.scroll === \"always\" ? \"scroll\" : \"auto\";\n  const writing = horizontal ? \"horizontal-tb\" : cfg.orientation === \"vertical-rl\" ? \"vertical-rl\" : cfg.orientation === \"vertical-lr\" ? \"vertical-lr\" : \"sideways-lr\";\n  scroll.push(`writing-mode:${writing}`);\n  scroll.push(horizontal ? `overflow-y:${overflowY};overflow-x:${overflowX}` : `overflow-x:${cfg.scroll === \"always\" ? \"scroll\" : \"auto\"};overflow-y:${cfg.wrap ? \"hidden\" : \"auto\"}`);\n\n  // Éditeur\n  const editor           = [];\n  const margins           = [];\n  let textAlign        ;\n  if (horizontal) {\n    margins.push(cfg.vAlign === \"top\" ? \"margin-block-end:auto\" : cfg.vAlign === \"bottom\" ? \"margin-block-start:auto\" : \"margin-block:auto\");\n    textAlign = cfg.hAlign;\n    editor.push(\"inline-size:100%\");\n  } else {\n    // Le long de la ligne (axe vertical) : haut/milieu/bas. Pour « bas → haut », le début de ligne est en bas.\n    const flipped = cfg.orientation === \"bottom-up\";\n    textAlign = cfg.vAlign === \"middle\" ? \"center\" : (cfg.vAlign === \"top\") !== flipped ? \"start\" : \"end\";\n    // Dans la largeur : les colonnes démarrent à droite (vertical-rl) ou à gauche (vertical-lr, bas → haut).\n    const startIsRight = cfg.orientation === \"vertical-rl\";\n    if (cfg.hAlign === \"center\" || cfg.hAlign === \"justify\") margins.push(\"margin-block:auto\");\n    else if ((cfg.hAlign === \"right\") === startIsRight) margins.push(\"margin-block-end:auto\"); // le bloc reste au début\n    else margins.push(\"margin-block-start:auto\");\n    editor.push(\"block-size:auto\", \"flex:1 1 auto\", \"min-block-size:1.5em\");\n    if (cfg.hAlign === \"justify\") textAlign = \"justify\";\n  }\n  editor.push(...margins, `text-align:${textAlign}`);\n  editor.push(`direction:${cfg.direction === \"auto\" ? \"ltr\" : cfg.direction}`);\n  if (cfg.direction === \"auto\") editor.push(\"unicode-bidi:plaintext\");\n  editor.push(`line-height:${cfg.lineHeight}`, `letter-spacing:${cfg.letterSpacing}px`, `padding:${cfg.padding}px`, `tab-size:${cfg.tabSize}`);\n  editor.push(cfg.wrap ? \"white-space:pre-wrap;overflow-wrap:anywhere\" : \"white-space:pre\");\n  const textFx = textEffectCss(cfg.textEffect, cfg.effectColor);\n  if (textFx) editor.push(textFx);\n  editor.push(\"box-sizing:border-box\", \"outline:none\");\n\n  return { frame: frame.join(\";\"), scroll: scroll.join(\";\"), editor: editor.join(\";\"), classes };\n}\n\n/** Attribut `resize` du cadre. */\nfunction frameResizeCss(cfg                )         {\n  return cfg.resize === \"none\" ? \"\" : `resize:${cfg.resize};overflow:hidden`;\n}\n\n// ───────────────────────── Aide à la saisie ─────────────────────────\n\n/** Texte inséré par la touche Tab, ou null si la touche doit garder son rôle (passer au champ suivant). */\nfunction tabInsertion(cfg                                             )                {\n  if (cfg.tabMode === \"tab\") return \"\\t\";\n  if (cfg.tabMode === \"spaces\") return \" \".repeat(cfg.tabSize);\n  return null;\n}\n\n/** Tronque un texte inséré pour respecter la longueur maximale (0 = illimité). */\nfunction clampInsertion(current        , inserted        , selected        , maxLength        )         {\n  if (maxLength <= 0) return inserted;\n  const room = Math.max(0, maxLength - (current - selected));\n  return [...inserted].slice(0, room).join(\"\");\n}\n\n\nconst TA_FONT_SIZES = [12, 14, 16, 18, 24, 32, 48];\nconst taEsc = (v) => String(v).replace(/[&<>\"]/g, (c) => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", \"\\\"\": \"&quot;\" }[c]));\n\n/** Barre d'outils de mise en forme (saisie enrichie) : construite par le navigateur, jamais écrite dans la page statique. */\nfunction textAreaToolbarMarkup(cfg) {\n  const b = (cmd, label, title) => `<button type=\"button\" class=\"ta-btn\" data-ta-cmd=\"${cmd}\" title=\"${taEsc(title)}\" aria-label=\"${taEsc(title)}\" aria-pressed=\"false\">${label}</button>`;\n  return `<div class=\"ta-toolbar\" role=\"toolbar\" aria-label=\"Mise en forme du texte\">\n    ${b(\"bold\", \"<b>G</b>\", \"Gras (Ctrl+B)\")}${b(\"italic\", \"<i>I</i>\", \"Italique (Ctrl+I)\")}${b(\"underline\", \"<u>S</u>\", \"Souligné (Ctrl+U)\")}${b(\"strikeThrough\", \"<s>B</s>\", \"Barré\")}\n    <span class=\"ta-sep\"></span>\n    ${b(\"highlight\", '<span class=\"ta-hl\">ab</span>', \"Surligner la sélection\")}<input type=\"color\" class=\"ta-color\" data-ta-hl value=\"${cfg.highlightColor}\" title=\"Couleur de surlignage\" aria-label=\"Couleur de surlignage\">\n    ${b(\"foreColor\", '<span class=\"ta-fc\">A</span>', \"Appliquer la couleur de texte\")}<input type=\"color\" class=\"ta-color\" data-ta-fc value=\"#dc2626\" title=\"Couleur du texte\" aria-label=\"Couleur du texte\">\n    <span class=\"ta-sep\"></span>\n    <select class=\"ta-select\" data-ta-size title=\"Taille du texte\" aria-label=\"Taille du texte\"><option value=\"\">Taille</option>${TA_FONT_SIZES.map((s) => `<option value=\"${s}\">${s}</option>`).join(\"\")}</select>\n    <select class=\"ta-select\" data-ta-effect title=\"Effet sur la sélection\" aria-label=\"Effet sur la sélection\"><option value=\"\">Effet</option>${TA_TEXT_EFFECTS.map((e) => `<option value=\"${e}\">${TA_LABELS.textEffect[e]}</option>`).join(\"\")}</select>\n    <span class=\"ta-sep\"></span>\n    ${b(\"justifyLeft\", \"⇤\", \"Aligner à gauche\")}${b(\"justifyCenter\", \"↔\", \"Centrer\")}${b(\"justifyRight\", \"⇥\", \"Aligner à droite\")}${b(\"justifyFull\", \"☰\", \"Justifier\")}\n    <span class=\"ta-sep\"></span>\n    ${b(\"insertUnorderedList\", \"•\", \"Liste à puces\")}${b(\"insertOrderedList\", \"1.\", \"Liste numérotée\")}\n    <span class=\"ta-sep\"></span>\n    ${b(\"undo\", \"↶\", \"Annuler (Ctrl+Z)\")}${b(\"redo\", \"↷\", \"Rétablir (Ctrl+Y)\")}${b(\"removeFormat\", \"✕\", \"Effacer la mise en forme\")}\n  </div>`;\n}\n\n/** Contenu initial publié : HTML nettoyé (saisie enrichie) ou texte brut échappé. */\nfunction textAreaInitialHtml(cfg) {\n  return cfg.rich ? sanitizeRichHtml(cfg.html) : plainTextToHtml(htmlToPlainText(cfg.html));\n}\n\n\n(function () {\n  var live = [];\n  var listening = false;\n  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return \"rgb(\" + ((n >> 16) & 255) + \", \" + ((n >> 8) & 255) + \", \" + (n & 255) + \")\"; }\n  function listen() {\n    if (listening) return;\n    listening = true;\n    document.addEventListener(\"selectionchange\", function () { for (var i = 0; i < live.length; i++) live[i].refresh(); });\n  }\n  function hydrate(root) {\n    if (root.getAttribute(\"data-ta-bound\") === \"1\") return;\n    root.setAttribute(\"data-ta-bound\", \"1\");\n    var editor = root.querySelector(\".ta-editor\");\n    var frame = root.querySelector(\".ta-frame\");\n    var scroll = root.querySelector(\".ta-scroll\");\n    var shadow = root.querySelector(\"textarea.ta-shadow\");\n    var fallback = root.querySelector(\".ta-fallback\");\n    var status = root.querySelector(\".ta-status\");\n    if (!editor || !frame || !scroll) return;\n    var raw = null; try { raw = JSON.parse(root.getAttribute(\"data-ta-config\") || \"null\"); } catch (e) { raw = null; }\n    var cfg = textAreaConfigOf({ textArea: raw });\n    root.classList.add(\"ta-js\");\n    if (fallback) fallback.parentNode.removeChild(fallback);\n    var state = { text: htmlToPlainText(editor.innerHTML) };\n    function length() { return Array.from(state.text).length; }\n    function notify(message) {\n      if (!status) return;\n      status.textContent = message;\n      setTimeout(function () { if (status.textContent === message) status.textContent = \"\"; }, 3500);\n    }\n    if (cfg.readOnly) return;\n\n    // L'étiquette visait le <textarea> de repli, supprimé à l'activation : un clic dessus place le curseur dans la zone.\n    var label = root.querySelector(\".ta-label\");\n    if (label) { label.removeAttribute(\"for\"); label.addEventListener(\"click\", function () { editor.focus(); }); }\n\n    editor.setAttribute(\"contenteditable\", cfg.rich ? \"true\" : \"plaintext-only\");\n    if (!cfg.rich && editor.contentEditable !== \"plaintext-only\") editor.contentEditable = \"true\";\n    editor.removeAttribute(\"aria-readonly\");\n\n    function update() {\n      var html = editor.innerHTML;\n      state.text = htmlToPlainText(html);\n      editor.classList.toggle(\"is-empty\", state.text === \"\" && !editor.querySelector(\"li\"));\n      if (shadow) shadow.value = state.text;\n      root.setAttribute(\"data-value\", state.text);\n      try { root.dispatchEvent(new CustomEvent(\"berkios:textinput\", { bubbles: true, detail: { id: root.getAttribute(\"data-ta-site\"), value: state.text, html: cfg.rich ? sanitizeRichHtml(html) : \"\" } })); } catch (e) {}\n    }\n\n    scroll.addEventListener(\"mousedown\", function (e) {\n      if (e.target === scroll || e.target === frame) {\n        e.preventDefault();\n        editor.focus();\n        var r = document.createRange(); r.selectNodeContents(editor); r.collapse(false);\n        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);\n      }\n    });\n    editor.addEventListener(\"input\", update);\n    editor.addEventListener(\"beforeinput\", function (e) {\n      if (!cfg.maxLength || !e.inputType || e.inputType.indexOf(\"insert\") !== 0) return;\n      var data = e.data || (e.dataTransfer && e.dataTransfer.getData(\"text/plain\")) || (e.inputType === \"insertParagraph\" || e.inputType === \"insertLineBreak\" ? \"\\n\" : \"\");\n      if (!data) return;\n      var selected = String(window.getSelection()).length;\n      if (length() + Array.from(data).length - selected > cfg.maxLength) e.preventDefault();\n    });\n\n    function insertText(text) {\n      var selected = Array.from(String(window.getSelection())).length;\n      var clamped = clampInsertion(length(), text, selected, cfg.maxLength);\n      if (!clamped) return;\n      if (cfg.rich && clamped.indexOf(\"\\n\") >= 0) {\n        clamped.split(\"\\n\").forEach(function (part, i) {\n          if (i > 0) document.execCommand(\"insertLineBreak\");\n          if (part) document.execCommand(\"insertText\", false, part);\n        });\n      } else document.execCommand(\"insertText\", false, clamped);\n      update();\n    }\n    editor.addEventListener(\"paste\", function (e) {\n      e.preventDefault();\n      var data = e.clipboardData;\n      if (!data) return;\n      var text = data.getData(\"text/plain\");\n      var html = cfg.rich ? data.getData(\"text/html\") : \"\";\n      if (html) {\n        var clean = sanitizeRichHtml(html).replace(/[\\r\\n]+\\s*/g, \" \");\n        var selected = Array.from(String(window.getSelection())).length;\n        if (!cfg.maxLength || length() - selected + Array.from(htmlToPlainText(clean)).length <= cfg.maxLength) { document.execCommand(\"insertHTML\", false, clean); update(); return; }\n      }\n      insertText(text.replace(/\\r\\n?/g, \"\\n\"));\n    });\n    editor.addEventListener(\"drop\", function (e) { e.preventDefault(); });\n\n    function inList() { var n = window.getSelection().anchorNode; var el = n && n.nodeType === 1 ? n : n && n.parentElement; return Boolean(el && el.closest(\"li\")); }\n    function outdent() {\n      var sel = window.getSelection();\n      if (!sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return;\n      var before = sel.anchorNode.data.slice(0, sel.anchorOffset);\n      var unit = tabInsertion(cfg);\n      var n = unit === \"\\t\" ? (before.slice(-1) === \"\\t\" ? 1 : 0) : unit && before.slice(-unit.length) === unit ? unit.length : 0;\n      for (var i = 0; i < n; i++) document.execCommand(\"delete\");\n      update();\n    }\n    editor.addEventListener(\"keydown\", function (e) {\n      if (e.key === \"Tab\" && !e.ctrlKey && !e.altKey && !e.metaKey) {\n        var unit = tabInsertion(cfg);\n        if (unit === null) return;\n        e.preventDefault();\n        if (e.shiftKey) outdent(); else insertText(unit);\n      } else if (e.key === \"Enter\" && !e.ctrlKey && !e.altKey && !e.metaKey && cfg.rich && !inList()) {\n        e.preventDefault();\n        insertText(\"\\n\");\n      }\n    });\n\n    if (!cfg.rich || !cfg.toolbar) return;\n    frame.insertAdjacentHTML(\"beforebegin\", textAreaToolbarMarkup(cfg));\n    var toolbar = root.querySelector(\".ta-toolbar\");\n    var saved = null;\n    function within(n) { return Boolean(n && editor.contains(n)); }\n    var entry = {\n      refresh: function () {\n        var sel = window.getSelection();\n        if (sel && sel.rangeCount && within(sel.anchorNode) && within(sel.focusNode)) saved = sel.getRangeAt(0).cloneRange(); else return;\n        var states = [\"bold\", \"italic\", \"underline\", \"strikeThrough\", \"insertUnorderedList\", \"insertOrderedList\", \"justifyLeft\", \"justifyCenter\", \"justifyRight\", \"justifyFull\"];\n        var buttons = toolbar.querySelectorAll(\"button[data-ta-cmd]\");\n        for (var i = 0; i < buttons.length; i++) {\n          var btn = buttons[i]; var cmd = btn.getAttribute(\"data-ta-cmd\") || \"\";\n          if (states.indexOf(cmd) >= 0) { var on = false; try { on = document.queryCommandState(cmd); } catch (e) {} btn.setAttribute(\"aria-pressed\", String(on)); }\n          else if (cmd === \"highlight\") {\n            var v = \"\"; try { v = document.queryCommandValue(\"hiliteColor\"); } catch (e) {}\n            var hl = toolbar.querySelector(\"[data-ta-hl]\"); var color = (hl && hl.value) || cfg.highlightColor;\n            btn.setAttribute(\"aria-pressed\", String(v.replace(/\\s/g, \"\") === hexToRgb(color).replace(/\\s/g, \"\")));\n          }\n        }\n      },\n    };\n    live.push(entry); listen();\n\n    function restore() {\n      editor.focus();\n      if (saved) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); }\n    }\n    function run(cmd, value) {\n      restore();\n      try { document.execCommand(\"styleWithCSS\", false, \"true\"); } catch (e) {}\n      document.execCommand(cmd, false, value);\n      update(); entry.refresh();\n    }\n    function wrapSelection(css) {\n      restore();\n      var sel = window.getSelection();\n      if (!sel || !sel.rangeCount || sel.isCollapsed) { notify(\"Sélectionnez d’abord le texte à mettre en forme.\"); return; }\n      var holder = document.createElement(\"div\");\n      holder.appendChild(sel.getRangeAt(0).cloneContents());\n      document.execCommand(\"insertHTML\", false, '<span data-ta-tmp=\"1\" style=\"' + css + '\">' + holder.innerHTML + \"</span>\");\n      var span = editor.querySelector(\"[data-ta-tmp]\");\n      if (span) {\n        span.removeAttribute(\"data-ta-tmp\");\n        var r = document.createRange(); r.selectNodeContents(span);\n        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);\n        saved = r.cloneRange();\n      }\n      update();\n    }\n    toolbar.addEventListener(\"mousedown\", function (e) { if (e.target.closest(\"button\")) e.preventDefault(); });\n    toolbar.addEventListener(\"click\", function (e) {\n      var btn = e.target.closest(\"button[data-ta-cmd]\");\n      if (!btn || btn.disabled) return;\n      var cmd = btn.getAttribute(\"data-ta-cmd\") || \"\";\n      if (cmd === \"highlight\") {\n        var hl = toolbar.querySelector(\"[data-ta-hl]\"); var color = (hl && hl.value) || cfg.highlightColor;\n        var current = \"\"; try { restore(); current = document.queryCommandValue(\"hiliteColor\"); } catch (err) {}\n        if (!String(window.getSelection()) && !saved) { notify(\"Sélectionnez d’abord le texte à surligner.\"); return; }\n        run(\"hiliteColor\", current.replace(/\\s/g, \"\") === hexToRgb(color).replace(/\\s/g, \"\") ? \"transparent\" : color);\n      } else if (cmd === \"foreColor\") {\n        var fc = toolbar.querySelector(\"[data-ta-fc]\"); run(\"foreColor\", (fc && fc.value) || \"#dc2626\");\n      } else run(cmd);\n    });\n    toolbar.addEventListener(\"change\", function (e) {\n      var t = e.target;\n      if (t.matches(\"[data-ta-hl]\")) { if (String(window.getSelection()) || saved) run(\"hiliteColor\", t.value); return; }\n      if (t.matches(\"[data-ta-fc]\")) { run(\"foreColor\", t.value); return; }\n      if (t.matches(\"[data-ta-size]\")) { var v = Number(t.value); if (v) wrapSelection(\"font-size:\" + v + \"px\"); t.value = \"\"; return; }\n      if (t.matches(\"[data-ta-effect]\")) { if (t.value) wrapSelection(selectionEffectCss(t.value, cfg.effectColor)); t.value = \"\"; }\n    });\n  }\n  function start() {\n    var roots = document.querySelectorAll(\"[data-ta-site]\");\n    for (var i = 0; i < roots.length; i++) hydrate(roots[i]);\n  }\n  if (document.readyState === \"loading\") document.addEventListener(\"DOMContentLoaded\", start); else start();\n})();\n})();\n";
/** Feuille de style des zones de texte (à ajouter à site.css). */
export const TEXTAREA_CSS = "/* BERKIOS GRAPHIC — zone de texte multiligne à saisie enrichie (TextArea). */\n.ta-root { gap: 6px; min-height: 0; }\n.ta-root > .w-text { flex: 0 0 auto; }\n\n.ta-toolbar { flex: 0 0 auto; display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; align-items: center; gap: 3px; padding: 3px 4px; border: 1px solid #d0d5dd; border-radius: 8px; background: #f8fafc; color: #344054; font-size: 12px; }\n.ta-toolbar > * { flex: 0 0 auto; }\n.ta-toolbar .ta-btn { min-width: 26px; height: 26px; padding: 0 6px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: inherit; font: inherit; line-height: 1; cursor: pointer; }\n.ta-toolbar .ta-btn:hover:not(:disabled) { background: #eaecf0; }\n.ta-toolbar .ta-btn[aria-pressed=\"true\"] { background: #dbeafe; border-color: #93c5fd; color: #1d4ed8; }\n.ta-toolbar .ta-btn:focus-visible, .ta-toolbar .ta-select:focus-visible, .ta-toolbar .ta-color:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }\n.ta-toolbar .ta-btn:disabled, .ta-toolbar .ta-select:disabled, .ta-toolbar .ta-color:disabled { opacity: .45; cursor: not-allowed; }\n.ta-toolbar .ta-sep { width: 1px; height: 18px; background: #d0d5dd; margin: 0 2px; }\n.ta-toolbar .ta-select { height: 26px; max-width: 84px; padding: 0 2px; border: 1px solid #d0d5dd; border-radius: 6px; background: #fff; color: inherit; font-size: 12px; }\n.ta-toolbar .ta-color { width: 22px; height: 22px; padding: 0; border: 1px solid #d0d5dd; border-radius: 6px; background: none; cursor: pointer; }\n.ta-toolbar .ta-hl { background: #fff59d; padding: 0 2px; border-radius: 2px; }\n.ta-toolbar .ta-fc { color: #dc2626; font-weight: 700; }\n\n.ta-frame { position: relative; display: flex; flex-direction: column; flex: 1 1 auto; min-height: 48px; min-width: 0; box-sizing: border-box; overflow: hidden; background: #fff; color: #101828; }\n.ta-frame:focus-within { outline: 2px solid color-mix(in srgb, var(--ta-accent, #2563eb) 60%, transparent); outline-offset: 1px; }\n.ta-frame.is-invalid { outline: 2px solid #d92d20; outline-offset: 1px; }\n.ta-scroll { flex: 1 1 auto; min-height: 0; min-width: 0; cursor: text; }\n.ta-thin .ta-scroll { scrollbar-width: thin; }\n.ta-scroll-hidden .ta-scroll { scrollbar-width: none; }\n.ta-scroll-hidden .ta-scroll::-webkit-scrollbar { display: none; }\n\n.ta-editor { font: inherit; color: inherit; }\n.ta-editor[contenteditable=\"false\"] { cursor: default; user-select: text; }\n.ta-editor.is-empty::before { content: attr(data-placeholder); color: #98a2b3; pointer-events: none; }\n.ta-editor mark { background: #fff59d; color: inherit; padding: 0; }\n.ta-editor ul, .ta-editor ol { margin: .25em 0; padding-inline-start: 1.6em; }\n.ta-editor p { margin: 0; }\n.ta-editor p, .ta-editor li { tab-size: inherit; }\n\n@media (prefers-color-scheme: dark) {\n  :root:not([data-studio-palette]) .ta-toolbar { background: #1d2939; border-color: #475467; color: #e4e7ec; }\n  :root:not([data-studio-palette]) .ta-toolbar .ta-btn:hover:not(:disabled) { background: #344054; }\n  :root:not([data-studio-palette]) .ta-toolbar .ta-select { background: #101828; border-color: #475467; }\n}\n\n\n\n/* v0.7.345 — en création, la zone de texte se déplace à la souris comme les autres composants. */\n.canvas:not(.preview) .ta-frame,\n.canvas:not(.preview) .ta-frame * { pointer-events: none; }\n\n/* Panneau « Paragraphe » : retraits et espacements des paragraphes sélectionnés. */\n.ta-para { flex: 0 0 auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; padding: 8px; border: 1px solid #d0d5dd; border-radius: 8px; background: #f8fafc; color: #344054; font-size: 11px; }\n.ta-para[hidden] { display: none; }\n.ta-para label { display: flex; flex-direction: column; gap: 2px; margin: 0; }\n.ta-para input, .ta-para select { width: 100%; box-sizing: border-box; height: 26px; padding: 0 4px; border: 1px solid #d0d5dd; border-radius: 6px; background: #fff; color: #101828; font-size: 12px; }\n.ta-para .ta-presets { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px; }\n.ta-para .ta-btn { height: 26px; padding: 0 8px; border: 1px solid #d0d5dd; border-radius: 6px; background: #fff; color: #344054; font-size: 12px; cursor: pointer; }\n.ta-site { display: flex; flex-direction: column; width: 100%; box-sizing: border-box; margin: 6px 0; }\n.ta-site .ta-label { font-weight: 600; }\n.ta-site .ta-status { min-height: 1em; font-size: .8em; opacity: .8; }\n.ta-site > textarea.ta-shadow { display: none !important; }\n.ta-site .ta-fallback { width: 100%; box-sizing: border-box; font: inherit; padding: 8px; border: 1px solid #98a2b3; border-radius: 6px; resize: vertical; }\n.ta-site.ta-js .ta-fallback { display: none; }\n.ta-site[data-ta-editable]:not(.ta-js) .ta-frame { display: none; }\n.ta-site .ta-frame { min-height: 96px; }\n.ta-site .ta-editor { min-height: 1.5em; }\n";
