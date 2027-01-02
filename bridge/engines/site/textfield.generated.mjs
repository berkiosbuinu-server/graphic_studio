// FICHIER GÉNÉRÉ par scripts/generate-site-textfield.mjs depuis studio/src/model/textfield.ts, textfield-dom.ts et textfield.css — ne pas modifier à la main.
// BERKIOS GRAPHIC Studio — composant « Champ de texte simple (TextField) » moderne.
//
// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet
// (`widget.textField`), la valide, transforme le texte saisi (casse, espaces), filtre les suggestions
// et produit le HTML du champ. Le Studio, le moteur de site web et les tests utilisent exactement ce code.
// Le comportement dans le navigateur (effacer, compteur, suggestions…) est dans `textfield-dom.ts`.

export const TEXTFIELD_COMPONENT_ID = "input.textfield";

                                                                     
                                        
/** floating : libellé flottant ; above : libellé au-dessus ; placeholder : le texte du composant sert de texte indicatif ; none : aucun libellé. */
                                                                        
                                                                                                       
                                                                             
                                                                                         
                                                  
                                                     
                                                  
                                                                              

                                  
                     
               
                         
                                                                                                                 
                      
                                    
                 
                                                                   
                 
                 
                                                                         
                      
                       
                                                             
                     
                                                                                   
                       
                    
                    
                      
                         
                         
                                                                                                         
                       
                                   
                           
                                                 
                     
                         
                                                                                
                
                                                                                 
                          
                        
                             
                         
                  
                        
                         
                                                          
                      
 

export const TF_VARIANTS                       = ["outlined", "filled", "underline", "pill"];
export const TF_SIZES                    = ["sm", "md", "lg"];
export const TF_LABEL_MODES                         = ["floating", "above", "placeholder", "none"];
export const TF_INPUT_MODES                         = ["text", "numeric", "decimal", "tel", "email", "url", "search", "none"];
export const TF_AUTOCAPITALIZE                              = ["none", "sentences", "words", "characters"];
export const TF_TRANSFORMS                         = ["none", "uppercase", "lowercase", "capitalize", "sentence"];
export const TF_ALIGNS                     = ["left", "center", "right"];
export const TF_BOX_EFFECTS                         = ["none", "shadow", "glow"];
export const TF_SUGGEST_MODES                           = ["contains", "starts"];
export const TF_ENTER_KEYS                        = ["enter", "next", "done", "go", "search", "send"];
export const TF_AUTOCOMPLETE_TOKENS                    = [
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
  }                          ,
}         ;

export const DEFAULT_TEXTFIELD                  = {
  variant: "outlined", size: "md", labelMode: "floating", placeholder: "", helper: "", prefix: "", suffix: "", leadingIcon: "", trailingIcon: "",
  clearable: true, showCounter: false, readOnly: false, disabled: false, spellcheck: false, selectOnFocus: false,
  inputMode: "text", autocomplete: "", autocapitalize: "none", enterKeyHint: "enter", enterNext: false,
  transform: "none", trim: false, collapseSpaces: false,
  suggestions: [], suggestMode: "contains", maxSuggestions: 6,
  hAlign: "left", letterSpacing: 0, boxEffect: "none", accentColor: "#2563eb",
};

export function defaultTextFieldConfig()                  { return { ...DEFAULT_TEXTFIELD, suggestions: [] }; }

/**
 * Vrai pour un champ de texte « moderne » :
 *  - le composant « Champ de texte simple (TextField) » du catalogue (identifiant stable ou ancien libellé) ;
 *  - le champ de saisie ordinaire de la palette (type « input » sans composant de catalogue) quand son type est texte, e-mail, téléphone ou adresse web.
 * Les autres champs (nombre, date, heure, mot de passe, listes, couleur…) gardent leur rendu propre.
 */
export function isTextFieldComponent(w                                                                                   )          {
  if (w.componentId === TEXTFIELD_COMPONENT_ID || /textfield|champ de texte simple/i.test(w.catalogType || "")) return true;
  return w.type === "input" && !w.componentId && !(w.catalogType || "").trim() && (!w.inputKind || ["text", "email", "tel", "url"].includes(w.inputKind));
}

// ───────────────────────── Validation de la configuration ─────────────────────────

const oneOf =                   (v         , list              , fallback   )    => (typeof v === "string" && (list                     ).includes(v) ? (v     ) : fallback);
const int = (v         , min        , max        , fallback        )         => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const dec = (v         , min        , max        , fallback        )         => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);
const bool = (v         , fallback         )          => (typeof v === "boolean" ? v : fallback);
const hex = (v         , fallback        )         => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);
const text = (v         , max        )         => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "");

/** Liste de suggestions : tableau ou texte « une par ligne » ; sans doublon, 300 au plus, 120 caractères chacune. */
export function normalizeSuggestions(raw         )           {
  const source = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/\r?\n/) : [];
  const seen = new Set        ();
  const out           = [];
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
export function normalizeTextFieldConfig(raw         )                  {
  const r = (raw && typeof raw === "object" ? raw : {})                           ;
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
export function textFieldConfigOf(w                         )                  {
  return w.textField ? normalizeTextFieldConfig(w.textField) : defaultTextFieldConfig();
}

// ───────────────────────── Transformation du texte saisi ─────────────────────────

/** Casse appliquée pendant la saisie. Les mots sont délimités par les espaces, tirets et apostrophes (« Jean-Pierre », « N’Djamena »). */
export function applyTransform(value        , mode             )         {
  switch (mode) {
    case "uppercase": return value.toLocaleUpperCase();
    case "lowercase": return value.toLocaleLowerCase();
    case "capitalize": return value.replace(/(^|[\s\-'’])(\p{L})/gu, (_m, sep        , ch        ) => sep + ch.toLocaleUpperCase());
    case "sentence": return value.replace(/(^\s*|[.!?…]\s+)(\p{L})/gu, (_m, sep        , ch        ) => sep + ch.toLocaleUpperCase());
    default: return value;
  }
}

/** Nettoyage des espaces à la fin de la saisie. */
export function normalizeSpaces(value        , opts                                            )         {
  let v = value;
  if (opts.collapseSpaces) v = v.replace(/[ \t ]{2,}/g, " ");
  if (opts.trim) v = v.trim();
  return v;
}

/** Texte du compteur : « 12 » ou « 12 / 80 ». La longueur est comptée en caractères visibles (points de code). */
export function counterText(value        , maxLength        )         {
  const n = Array.from(value).length;
  return maxLength > 0 ? `${n} / ${maxLength}` : String(n);
}

// ───────────────────────── Suggestions ─────────────────────────

                                                                          

/** Passe en minuscules sans accents et mémorise, pour chaque caractère obtenu, sa position dans le texte d'origine. */
function foldWithMap(source        )                                                    {
  let folded = "";
  const map           = [];
  const ends           = [];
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
export function filterSuggestions(list                   , query        , opts                                      )                 {
  const q = foldWithMap(query.trim()).folded;
  if (!q) return [];
  const out                 = [];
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

const escHtml = (v        ) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]          ));

/** HTML d'une suggestion : texte échappé, partie correspondante entre <mark>. */
export function suggestionHtml(s              )         {
  return `${escHtml(s.text.slice(0, s.start))}<mark>${escHtml(s.text.slice(s.start, s.end))}</mark>${escHtml(s.text.slice(s.end))}`;
}

// ───────────────────────── Mise en page et HTML ─────────────────────────

                                 
                      
                 
                    
                      
                       
                       
                  
 

const CSS_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*,\s*\d{1,3}(\.\d+)?%?\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const color = (v         , fallback        )         => (typeof v === "string" && CSS_COLOR.test(v.trim()) ? v.trim() : fallback);
const px = (v         , min        , max        , fallback        )         => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Propriétés CSS personnalisées du champ (couleurs, bordure, arrondi) calculées depuis le style du composant. */
export function textFieldCssVars(cfg                 , style                 = {})         {
  const radius = cfg.variant === "pill" ? 999 : px(style.radius, 0, 60, 8);
  const bw = cfg.variant === "underline" ? Math.max(1, px(style.borderWidth, 0, 8, 1)) : px(style.borderWidth, 0, 8, 1);
  const vars           = [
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

                                       
                                                            
             
                       
                                                        
                
                     
                
                                                      
                
                                                                         
                       
                         
                                                                                     
                     
                     
                                                                                          
                        
                                               
                
                                                                                                      
                     
                                                          
                     
                                                                                                            
                    
 

/** Classes décrivant la présentation du champ. */
export function textFieldClasses(cfg                 , labelMode             )           {
  return ["tf-root", `tf-${cfg.variant}`, `tf-${cfg.size}`, `tf-label-${labelMode}`, cfg.boxEffect !== "none" ? `tf-fx-${cfg.boxEffect}` : "", cfg.disabled ? "is-disabled" : "", cfg.readOnly ? "is-readonly" : ""].filter(Boolean);
}

/** Mode de libellé réellement appliqué : sans libellé, le champ flottant et le libellé au-dessus se replient sur le texte indicatif. */
export function effectiveLabelMode(cfg                 , label        )              {
  if (!label.trim() && (cfg.labelMode === "floating" || cfg.labelMode === "above")) return "none";
  return cfg.labelMode;
}

/** HTML complet du champ (un seul élément racine). Tout le texte variable est échappé. */
export function textFieldMarkup(o                      )         {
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


/** Script à publier (textfield.js) : le même code que le Studio. */
export const TEXTFIELD_CLIENT_JS = "/* BERKIOS GRAPHIC — champs de texte du site web (généré). */\n(function () {\n\"use strict\";\n// BERKIOS GRAPHIC Studio — composant « Champ de texte simple (TextField) » moderne.\n//\n// Ce module n'utilise pas le DOM : il décrit la configuration enregistrée dans le projet\n// (`widget.textField`), la valide, transforme le texte saisi (casse, espaces), filtre les suggestions\n// et produit le HTML du champ. Le Studio, le moteur de site web et les tests utilisent exactement ce code.\n// Le comportement dans le navigateur (effacer, compteur, suggestions…) est dans `textfield-dom.ts`.\n\nconst TEXTFIELD_COMPONENT_ID = \"input.textfield\";\n\n                                                                     \n                                        \n/** floating : libellé flottant ; above : libellé au-dessus ; placeholder : le texte du composant sert de texte indicatif ; none : aucun libellé. */\n                                                                        \n                                                                                                       \n                                                                             \n                                                                                         \n                                                  \n                                                     \n                                                  \n                                                                              \n\n                                  \n                     \n               \n                         \n                                                                                                                 \n                      \n                                    \n                 \n                                                                   \n                 \n                 \n                                                                         \n                      \n                       \n                                                             \n                     \n                                                                                   \n                       \n                    \n                    \n                      \n                         \n                         \n                                                                                                         \n                       \n                                   \n                           \n                                                 \n                     \n                         \n                                                                                \n                \n                                                                                 \n                          \n                        \n                             \n                         \n                  \n                        \n                         \n                                                          \n                      \n \n\nconst TF_VARIANTS                       = [\"outlined\", \"filled\", \"underline\", \"pill\"];\nconst TF_SIZES                    = [\"sm\", \"md\", \"lg\"];\nconst TF_LABEL_MODES                         = [\"floating\", \"above\", \"placeholder\", \"none\"];\nconst TF_INPUT_MODES                         = [\"text\", \"numeric\", \"decimal\", \"tel\", \"email\", \"url\", \"search\", \"none\"];\nconst TF_AUTOCAPITALIZE                              = [\"none\", \"sentences\", \"words\", \"characters\"];\nconst TF_TRANSFORMS                         = [\"none\", \"uppercase\", \"lowercase\", \"capitalize\", \"sentence\"];\nconst TF_ALIGNS                     = [\"left\", \"center\", \"right\"];\nconst TF_BOX_EFFECTS                         = [\"none\", \"shadow\", \"glow\"];\nconst TF_SUGGEST_MODES                           = [\"contains\", \"starts\"];\nconst TF_ENTER_KEYS                        = [\"enter\", \"next\", \"done\", \"go\", \"search\", \"send\"];\nconst TF_AUTOCOMPLETE_TOKENS                    = [\n  \"\", \"off\", \"on\", \"name\", \"given-name\", \"family-name\", \"username\", \"email\", \"tel\", \"street-address\", \"postal-code\", \"address-level2\",\n  \"country-name\", \"organization\", \"organization-title\", \"one-time-code\", \"bday\", \"url\",\n];\n\nconst TF_LABELS = {\n  variant: { outlined: \"Contour\", filled: \"Rempli\", underline: \"Soulignement\", pill: \"Pilule (arrondi complet)\" },\n  size: { sm: \"Compact\", md: \"Normal\", lg: \"Grand\" },\n  labelMode: { floating: \"Libellé flottant\", above: \"Libellé au-dessus\", placeholder: \"Texte indicatif seulement\", none: \"Aucun libellé\" },\n  inputMode: { text: \"Texte\", numeric: \"Clavier numérique (chiffres)\", decimal: \"Clavier décimal\", tel: \"Téléphone\", email: \"E-mail\", url: \"Adresse web\", search: \"Recherche\", none: \"Aucun clavier virtuel\" },\n  autocapitalize: { none: \"Jamais\", sentences: \"Début de phrase\", words: \"Chaque mot\", characters: \"Tout en majuscules\" },\n  transform: { none: \"Aucune\", uppercase: \"MAJUSCULES\", lowercase: \"minuscules\", capitalize: \"Chaque Mot En Capitale\", sentence: \"Début de phrase en capitale\" },\n  hAlign: { left: \"Gauche\", center: \"Centre\", right: \"Droite\" },\n  boxEffect: { none: \"Aucun\", shadow: \"Ombre portée\", glow: \"Halo\" },\n  suggestMode: { contains: \"Contient la saisie\", starts: \"Commence par la saisie\" },\n  enterKeyHint: { enter: \"Entrée\", next: \"Suivant\", done: \"Terminé\", go: \"Aller\", search: \"Rechercher\", send: \"Envoyer\" },\n  autocomplete: {\n    \"\": \"Selon le navigateur\", off: \"Désactivée\", on: \"Activée\", name: \"Nom complet\", \"given-name\": \"Prénom\", \"family-name\": \"Nom de famille\", username: \"Identifiant\",\n    email: \"Adresse e-mail\", tel: \"Téléphone\", \"street-address\": \"Adresse\", \"postal-code\": \"Code postal\", \"address-level2\": \"Ville\", \"country-name\": \"Pays\",\n    organization: \"Organisation\", \"organization-title\": \"Fonction\", \"one-time-code\": \"Code à usage unique\", bday: \"Date de naissance\", url: \"Site web\",\n  }                          ,\n}         ;\n\nconst DEFAULT_TEXTFIELD                  = {\n  variant: \"outlined\", size: \"md\", labelMode: \"floating\", placeholder: \"\", helper: \"\", prefix: \"\", suffix: \"\", leadingIcon: \"\", trailingIcon: \"\",\n  clearable: true, showCounter: false, readOnly: false, disabled: false, spellcheck: false, selectOnFocus: false,\n  inputMode: \"text\", autocomplete: \"\", autocapitalize: \"none\", enterKeyHint: \"enter\", enterNext: false,\n  transform: \"none\", trim: false, collapseSpaces: false,\n  suggestions: [], suggestMode: \"contains\", maxSuggestions: 6,\n  hAlign: \"left\", letterSpacing: 0, boxEffect: \"none\", accentColor: \"#2563eb\",\n};\n\nfunction defaultTextFieldConfig()                  { return { ...DEFAULT_TEXTFIELD, suggestions: [] }; }\n\n/**\n * Vrai pour un champ de texte « moderne » :\n *  - le composant « Champ de texte simple (TextField) » du catalogue (identifiant stable ou ancien libellé) ;\n *  - le champ de saisie ordinaire de la palette (type « input » sans composant de catalogue) quand son type est texte, e-mail, téléphone ou adresse web.\n * Les autres champs (nombre, date, heure, mot de passe, listes, couleur…) gardent leur rendu propre.\n */\nfunction isTextFieldComponent(w                                                                                   )          {\n  if (w.componentId === TEXTFIELD_COMPONENT_ID || /textfield|champ de texte simple/i.test(w.catalogType || \"\")) return true;\n  return w.type === \"input\" && !w.componentId && !(w.catalogType || \"\").trim() && (!w.inputKind || [\"text\", \"email\", \"tel\", \"url\"].includes(w.inputKind));\n}\n\n// ───────────────────────── Validation de la configuration ─────────────────────────\n\nconst oneOf =                   (v         , list              , fallback   )    => (typeof v === \"string\" && (list                     ).includes(v) ? (v     ) : fallback);\nconst int = (v         , min        , max        , fallback        )         => (typeof v === \"number\" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);\nconst dec = (v         , min        , max        , fallback        )         => (typeof v === \"number\" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback);\nconst bool = (v         , fallback         )          => (typeof v === \"boolean\" ? v : fallback);\nconst hex = (v         , fallback        )         => (typeof v === \"string\" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);\nconst text = (v         , max        )         => (typeof v === \"string\" ? v.replace(/[\\u0000-\\u001f\\u007f]/g, \" \").slice(0, max) : \"\");\n\n/** Liste de suggestions : tableau ou texte « une par ligne » ; sans doublon, 300 au plus, 120 caractères chacune. */\nfunction normalizeSuggestions(raw         )           {\n  const source = Array.isArray(raw) ? raw : typeof raw === \"string\" ? raw.split(/\\r?\\n/) : [];\n  const seen = new Set        ();\n  const out           = [];\n  for (const item of source) {\n    if (typeof item !== \"string\") continue;\n    const value = item.replace(/[\\u0000-\\u001f\\u007f]/g, \" \").trim().slice(0, 120);\n    if (!value || seen.has(value)) continue;\n    seen.add(value);\n    out.push(value);\n    if (out.length >= 300) break;\n  }\n  return out;\n}\n\n/** Normalise une configuration reçue d'un fichier projet (valeurs inconnues ou hors limites remplacées par les défauts). */\nfunction normalizeTextFieldConfig(raw         )                  {\n  const r = (raw && typeof raw === \"object\" ? raw : {})                           ;\n  const d = DEFAULT_TEXTFIELD;\n  const ac = typeof r.autocomplete === \"string\" && TF_AUTOCOMPLETE_TOKENS.includes(r.autocomplete) ? r.autocomplete : d.autocomplete;\n  return {\n    variant: oneOf(r.variant, TF_VARIANTS, d.variant),\n    size: oneOf(r.size, TF_SIZES, d.size),\n    labelMode: oneOf(r.labelMode, TF_LABEL_MODES, d.labelMode),\n    placeholder: text(r.placeholder, 200),\n    helper: text(r.helper, 300),\n    prefix: text(r.prefix, 16),\n    suffix: text(r.suffix, 16),\n    leadingIcon: text(r.leadingIcon, 4),\n    trailingIcon: text(r.trailingIcon, 4),\n    clearable: bool(r.clearable, d.clearable),\n    showCounter: bool(r.showCounter, d.showCounter),\n    readOnly: bool(r.readOnly, d.readOnly),\n    disabled: bool(r.disabled, d.disabled),\n    spellcheck: bool(r.spellcheck, d.spellcheck),\n    selectOnFocus: bool(r.selectOnFocus, d.selectOnFocus),\n    inputMode: oneOf(r.inputMode, TF_INPUT_MODES, d.inputMode),\n    autocomplete: ac,\n    autocapitalize: oneOf(r.autocapitalize, TF_AUTOCAPITALIZE, d.autocapitalize),\n    enterKeyHint: oneOf(r.enterKeyHint, TF_ENTER_KEYS, d.enterKeyHint),\n    enterNext: bool(r.enterNext, d.enterNext),\n    transform: oneOf(r.transform, TF_TRANSFORMS, d.transform),\n    trim: bool(r.trim, d.trim),\n    collapseSpaces: bool(r.collapseSpaces, d.collapseSpaces),\n    suggestions: normalizeSuggestions(r.suggestions),\n    suggestMode: oneOf(r.suggestMode, TF_SUGGEST_MODES, d.suggestMode),\n    maxSuggestions: int(r.maxSuggestions, 1, 12, d.maxSuggestions),\n    hAlign: oneOf(r.hAlign, TF_ALIGNS, d.hAlign),\n    letterSpacing: dec(r.letterSpacing, -2, 12, d.letterSpacing),\n    boxEffect: oneOf(r.boxEffect, TF_BOX_EFFECTS, d.boxEffect),\n    accentColor: hex(r.accentColor, d.accentColor),\n  };\n}\n\n/** Configuration effective d'un composant : celle enregistrée, ou les valeurs par défaut pour un ancien projet. */\nfunction textFieldConfigOf(w                         )                  {\n  return w.textField ? normalizeTextFieldConfig(w.textField) : defaultTextFieldConfig();\n}\n\n// ───────────────────────── Transformation du texte saisi ─────────────────────────\n\n/** Casse appliquée pendant la saisie. Les mots sont délimités par les espaces, tirets et apostrophes (« Jean-Pierre », « N’Djamena »). */\nfunction applyTransform(value        , mode             )         {\n  switch (mode) {\n    case \"uppercase\": return value.toLocaleUpperCase();\n    case \"lowercase\": return value.toLocaleLowerCase();\n    case \"capitalize\": return value.replace(/(^|[\\s\\-'’])(\\p{L})/gu, (_m, sep        , ch        ) => sep + ch.toLocaleUpperCase());\n    case \"sentence\": return value.replace(/(^\\s*|[.!?…]\\s+)(\\p{L})/gu, (_m, sep        , ch        ) => sep + ch.toLocaleUpperCase());\n    default: return value;\n  }\n}\n\n/** Nettoyage des espaces à la fin de la saisie. */\nfunction normalizeSpaces(value        , opts                                            )         {\n  let v = value;\n  if (opts.collapseSpaces) v = v.replace(/[ \\t ]{2,}/g, \" \");\n  if (opts.trim) v = v.trim();\n  return v;\n}\n\n/** Texte du compteur : « 12 » ou « 12 / 80 ». La longueur est comptée en caractères visibles (points de code). */\nfunction counterText(value        , maxLength        )         {\n  const n = Array.from(value).length;\n  return maxLength > 0 ? `${n} / ${maxLength}` : String(n);\n}\n\n// ───────────────────────── Suggestions ─────────────────────────\n\n                                                                          \n\n/** Passe en minuscules sans accents et mémorise, pour chaque caractère obtenu, sa position dans le texte d'origine. */\nfunction foldWithMap(source        )                                                    {\n  let folded = \"\";\n  const map           = [];\n  const ends           = [];\n  let index = 0;\n  for (const ch of source) {\n    const f = ch.normalize(\"NFD\").replace(/\\p{M}/gu, \"\").toLocaleLowerCase();\n    for (const unit of f) {\n      for (let k = 0; k < unit.length; k++) { map.push(index); ends.push(index + ch.length); }\n      folded += unit;\n    }\n    index += ch.length;\n  }\n  return { folded, map, ends };\n}\n\n/** Suggestions correspondant à la saisie (sans tenir compte des majuscules ni des accents), avec la partie à surligner. */\nfunction filterSuggestions(list                   , query        , opts                                      )                 {\n  const q = foldWithMap(query.trim()).folded;\n  if (!q) return [];\n  const out                 = [];\n  for (const item of list) {\n    const f = foldWithMap(item);\n    const at = opts.mode === \"starts\" ? (f.folded.startsWith(q) ? 0 : -1) : f.folded.indexOf(q);\n    if (at < 0) continue;\n    if (f.folded === q) continue; // déjà saisie en entier\n    out.push({ text: item, start: f.map[at], end: f.ends[at + q.length - 1] });\n    if (out.length >= opts.max) break;\n  }\n  return out;\n}\n\nconst escHtml = (v        ) => v.replace(/[&<>\"']/g, (c) => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", \"\\\"\": \"&quot;\", \"'\": \"&#39;\" }[c]          ));\n\n/** HTML d'une suggestion : texte échappé, partie correspondante entre <mark>. */\nfunction suggestionHtml(s              )         {\n  return `${escHtml(s.text.slice(0, s.start))}<mark>${escHtml(s.text.slice(s.start, s.end))}</mark>${escHtml(s.text.slice(s.end))}`;\n}\n\n// ───────────────────────── Mise en page et HTML ─────────────────────────\n\n                                 \n                      \n                 \n                    \n                      \n                       \n                       \n                  \n \n\nconst CSS_COLOR = /^(#[0-9a-f]{3,8}|rgba?\\(\\s*\\d{1,3}(\\.\\d+)?%?\\s*,\\s*\\d{1,3}(\\.\\d+)?%?\\s*,\\s*\\d{1,3}(\\.\\d+)?%?\\s*(,\\s*(0|1|0?\\.\\d+)\\s*)?\\)|[a-z]{3,20})$/i;\nconst color = (v         , fallback        )         => (typeof v === \"string\" && CSS_COLOR.test(v.trim()) ? v.trim() : fallback);\nconst px = (v         , min        , max        , fallback        )         => (typeof v === \"number\" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);\n\n/** Propriétés CSS personnalisées du champ (couleurs, bordure, arrondi) calculées depuis le style du composant. */\nfunction textFieldCssVars(cfg                 , style                 = {})         {\n  const radius = cfg.variant === \"pill\" ? 999 : px(style.radius, 0, 60, 8);\n  const bw = cfg.variant === \"underline\" ? Math.max(1, px(style.borderWidth, 0, 8, 1)) : px(style.borderWidth, 0, 8, 1);\n  const vars           = [\n    `--tf-bg:${color(style.background, \"#ffffff\")}`,\n    `--tf-fg:${color(style.color, \"#182230\")}`,\n    `--tf-bd:${color(style.borderColor, \"#cbd5e1\")}`,\n    `--tf-bw:${bw}px`,\n    `--tf-r:${radius}px`,\n    `--tf-fs:${px(style.fontSize, 8, 96, 14)}px`,\n    `--tf-fw:${style.fontWeight === \"bold\" ? 700 : 400}`,\n    `--tf-accent:${cfg.accentColor}`,\n    `--tf-align:${cfg.hAlign}`,\n    `--tf-ls:${cfg.letterSpacing}px`,\n  ];\n  return vars.join(\";\");\n}\n\n                                       \n                                                            \n             \n                       \n                                                        \n                \n                     \n                \n                                                      \n                \n                                                                         \n                       \n                         \n                                                                                     \n                     \n                     \n                                                                                          \n                        \n                                               \n                \n                                                                                                      \n                     \n                                                          \n                     \n                                                                                                            \n                    \n \n\n/** Classes décrivant la présentation du champ. */\nfunction textFieldClasses(cfg                 , labelMode             )           {\n  return [\"tf-root\", `tf-${cfg.variant}`, `tf-${cfg.size}`, `tf-label-${labelMode}`, cfg.boxEffect !== \"none\" ? `tf-fx-${cfg.boxEffect}` : \"\", cfg.disabled ? \"is-disabled\" : \"\", cfg.readOnly ? \"is-readonly\" : \"\"].filter(Boolean);\n}\n\n/** Mode de libellé réellement appliqué : sans libellé, le champ flottant et le libellé au-dessus se replient sur le texte indicatif. */\nfunction effectiveLabelMode(cfg                 , label        )              {\n  if (!label.trim() && (cfg.labelMode === \"floating\" || cfg.labelMode === \"above\")) return \"none\";\n  return cfg.labelMode;\n}\n\n/** HTML complet du champ (un seul élément racine). Tout le texte variable est échappé. */\nfunction textFieldMarkup(o                      )         {\n  const cfg = o.cfg;\n  const label = o.label.trim();\n  const mode = effectiveLabelMode(cfg, label);\n  const id = `${o.id}-input`;\n  const max = o.maxLength && o.maxLength > 0 ? Math.floor(o.maxLength) : 0;\n  const type = o.type && /^(text|email|tel|url|search)$/.test(o.type) ? o.type : \"text\";\n  const placeholder = mode === \"placeholder\" ? (cfg.placeholder || label) : cfg.placeholder;\n  const lead = cfg.leadingIcon ? `<span class=\"tf-icon tf-lead\" aria-hidden=\"true\">${escHtml(cfg.leadingIcon)}</span>` : (o.iconHtml ? `<span class=\"tf-icon tf-lead\">${o.iconHtml}</span>` : \"\");\n  const trail = cfg.trailingIcon ? `<span class=\"tf-icon tf-trail\" aria-hidden=\"true\">${escHtml(cfg.trailingIcon)}</span>` : \"\";\n  const inert = !o.interactive;\n  const attrs = [\n    `class=\"tf-input w-native\"`,\n    `id=\"${escHtml(id)}\"`,\n    `type=\"${type}\"`,\n    o.name ? `name=\"${escHtml(o.name)}\"` : \"\",\n    `value=\"${escHtml(o.value)}\"`,\n    // Un caractère vide garde « :placeholder-shown » exact pour le libellé flottant et le bouton d'effacement.\n    `placeholder=\"${escHtml(placeholder || \" \")}\"`,\n    label ? `aria-label=\"${escHtml(label)}\"` : \"\",\n    max ? `maxlength=\"${max}\"` : \"\",\n    o.required ? `required aria-required=\"true\"` : \"\",\n    cfg.inputMode !== \"text\" ? `inputmode=\"${cfg.inputMode}\"` : \"\",\n    cfg.autocomplete ? `autocomplete=\"${escHtml(cfg.autocomplete)}\"` : \"\",\n    cfg.autocapitalize !== \"none\" ? `autocapitalize=\"${cfg.autocapitalize}\"` : `autocapitalize=\"off\"`,\n    cfg.enterKeyHint !== \"enter\" ? `enterkeyhint=\"${cfg.enterKeyHint}\"` : \"\",\n    `spellcheck=\"${cfg.spellcheck}\"`,\n    cfg.readOnly || inert ? \"readonly\" : \"\",\n    cfg.disabled ? \"disabled\" : \"\",\n    inert ? `tabindex=\"-1\"` : \"\",\n    cfg.suggestions.length ? `role=\"combobox\" aria-autocomplete=\"list\" aria-expanded=\"false\" aria-controls=\"${escHtml(o.id)}-list\"` : \"\",\n    o.controlAttrs || \"\",\n  ].filter(Boolean).join(\" \");\n  const star = o.required ? `<span class=\"tf-req\" aria-hidden=\"true\"> *</span>` : \"\";\n  const floating = mode === \"floating\" ? `<label class=\"tf-float\" for=\"${escHtml(id)}\">${o.labelHtml ?? escHtml(label)}${star}</label>` : \"\";\n  const above = mode === \"above\" ? `<label class=\"tf-label\" for=\"${escHtml(id)}\">${o.labelHtml ?? escHtml(label)}${star}</label>` : \"\";\n  const clear = cfg.clearable && !cfg.readOnly && !cfg.disabled ? `<button type=\"button\" class=\"tf-clear\" data-tf-clear aria-label=\"Effacer le champ\" title=\"Effacer\"${inert ? ` tabindex=\"-1\"` : \"\"}>×</button>` : \"\";\n  const list = cfg.suggestions.length ? `<ul class=\"tf-list\" id=\"${escHtml(o.id)}-list\" role=\"listbox\" hidden></ul>` : \"\";\n  const counter = cfg.showCounter ? `<small class=\"tf-counter\" data-tf-counter aria-hidden=\"true\">${escHtml(counterText(o.value, max))}</small>` : \"\";\n  const helper = cfg.helper ? `<small class=\"tf-helper\" id=\"${escHtml(o.id)}-help\">${escHtml(cfg.helper)}</small>` : \"\";\n  const foot = helper || counter ? `<div class=\"tf-foot\">${helper}${counter}</div>` : \"\";\n  const classes = [...textFieldClasses(cfg, mode), o.rootClass || \"\"].filter(Boolean).join(\" \");\n  const cfgJson = escHtml(JSON.stringify({ ...cfg, suggestions: cfg.suggestions, maxLength: max }));\n  return `<div class=\"${classes}\" data-textfield-root data-tf-config=\"${cfgJson}\" style=\"${textFieldCssVars(cfg, o.style)}${o.rootStyle ? `;${o.rootStyle}` : \"\"}\">`\n    + above\n    + `<div class=\"tf-frame\">${lead}${cfg.prefix ? `<span class=\"tf-prefix\">${escHtml(cfg.prefix)}</span>` : \"\"}`\n    + `<div class=\"tf-field\"><input ${attrs}>${floating}${clear}${list}<small class=\"validation-message\" data-validation-message aria-live=\"polite\" hidden></small></div>`\n    + `${cfg.suffix ? `<span class=\"tf-suffix\">${escHtml(cfg.suffix)}</span>` : \"\"}${trail}</div>`\n    + foot\n    + `</div>`;\n}\n\n// BERKIOS GRAPHIC Studio — comportement dans le navigateur du « Champ de texte simple (TextField) ».\n//\n// Ce fichier est partagé : le Studio l'importe tel quel, et `scripts/generate-site-textfield.mjs` en tire le script\n// `textfield.js` du site web (types retirés, aucune dépendance au Studio). Il ne doit donc utiliser que des API standard\n// du navigateur et les fonctions de `model/textfield.ts`.\n//\n// Le vrai champ `<input class=\"tf-input\">` reste l'élément lu par le reste du Studio (formulaires, liaisons, validation,\n// commandes BERKIOS CODE : `.value`, `focus()`, événement `input`). Ce code ne fait qu'ajouter le confort de saisie.\n                                                                          \n\n                                 \n                                                                             \n                                                   \n \n\nconst tfRefreshers = new WeakMap                         ();\n\nconst TF_FOCUSABLE = 'input:not([type=\"hidden\"]):not([disabled]):not([readonly]):not([tabindex=\"-1\"]), select:not([disabled]), textarea:not([disabled]):not([hidden]):not([tabindex=\"-1\"])';\n\nfunction tfFocusNext(from             )       {\n  const all = Array.from(document.querySelectorAll             (TF_FOCUSABLE)).filter((el) => el.offsetParent !== null || el === from);\n  const at = all.indexOf(from);\n  const next = at >= 0 ? all[at + 1] : undefined;\n  if (next) next.focus();\n}\n\nfunction tfBind(el             , id               , hooks                )       {\n  let cfg                                          ;\n  try { cfg = JSON.parse(el.getAttribute(\"data-tf-config\") || \"{}\"); } catch { return; }\n  const input = el.querySelector                  (\".tf-input\");\n  if (!input) return;\n  const list = el.querySelector             (\".tf-list\");\n  const counter = el.querySelector             (\"[data-tf-counter]\");\n  const clear = el.querySelector             (\"[data-tf-clear]\");\n  const max = Number(cfg.maxLength) || 0;\n  // Site sans JavaScript : une <datalist> native sert de repli ; avec JavaScript, la liste du champ la remplace.\n  input.removeAttribute(\"list\");\n  const suggestions           = Array.isArray(cfg.suggestions) ? cfg.suggestions : [];\n  let shown                 = [];\n  let active = -1;\n\n  const refresh = ()       => {\n    if (counter) {\n      counter.textContent = counterText(input.value, max);\n      el.classList.toggle(\"is-near-limit\", max > 0 && Array.from(input.value).length >= max * 0.9);\n    }\n  };\n  tfRefreshers.set(el, refresh);\n\n  const notify = ()       => { refresh(); if (hooks.onValue) hooks.onValue(id, input.value); };\n  const setValue = (value        )       => {\n    input.value = value;\n    input.dispatchEvent(new Event(\"input\", { bubbles: true }));\n  };\n\n  // ── Suggestions (liste déroulante accessible : combobox / listbox) ──\n  const setActive = (index        )       => {\n    if (!list) return;\n    active = index;\n    list.querySelectorAll             (\"[role=option]\").forEach((opt, i) => {\n      opt.setAttribute(\"aria-selected\", i === index ? \"true\" : \"false\");\n      opt.classList.toggle(\"is-active\", i === index);\n    });\n    const current = list.querySelector             (`[data-i=\"${index}\"]`);\n    if (current) { input.setAttribute(\"aria-activedescendant\", current.id); current.scrollIntoView({ block: \"nearest\" }); }\n    else input.removeAttribute(\"aria-activedescendant\");\n  };\n  const closeList = ()       => {\n    if (!list) return;\n    list.hidden = true;\n    shown = [];\n    active = -1;\n    input.setAttribute(\"aria-expanded\", \"false\");\n    input.removeAttribute(\"aria-activedescendant\");\n  };\n  const openList = (items                )       => {\n    if (!list) return;\n    if (!items.length) { closeList(); return; }\n    shown = items;\n    const base = list.id || \"tf-list\";\n    list.innerHTML = items.map((s, i) => `<li role=\"option\" id=\"${base}-o${i}\" data-i=\"${i}\" aria-selected=\"false\">${suggestionHtml(s)}</li>`).join(\"\");\n    list.hidden = false;\n    input.setAttribute(\"aria-expanded\", \"true\");\n    active = -1;\n  };\n  const update = ()       => {\n    if (!list || !suggestions.length || input.readOnly || input.disabled || document.activeElement !== input) { closeList(); return; }\n    openList(filterSuggestions(suggestions, input.value, { mode: cfg.suggestMode === \"starts\" ? \"starts\" : \"contains\", max: Number(cfg.maxSuggestions) || 6 }));\n  };\n  const choose = (index        )       => {\n    const picked = shown[index];\n    if (!picked) return;\n    closeList();\n    setValue(picked.text);\n    input.focus();\n  };\n\n  if (list) {\n    // mousedown (et non click) : le champ garde le focus pendant le choix.\n    list.addEventListener(\"mousedown\", (ev) => {\n      const option = (ev.target               ).closest             (\"[role=option]\");\n      if (!option) return;\n      ev.preventDefault();\n      choose(Number(option.getAttribute(\"data-i\")));\n    });\n  }\n\n  input.addEventListener(\"input\", (ev) => {\n    if (cfg.transform && cfg.transform !== \"none\" && !(ev              ).isComposing) {\n      const before = input.value;\n      const after = applyTransform(before, cfg.transform);\n      if (after !== before) {\n        const s = input.selectionStart;\n        const e = input.selectionEnd;\n        input.value = after;\n        try { input.setSelectionRange(s === null ? after.length : Math.min(s, after.length), e === null ? after.length : Math.min(e, after.length)); } catch { /* type sans sélection */ }\n      }\n    }\n    notify();\n    update();\n  });\n  input.addEventListener(\"change\", refresh);\n\n  input.addEventListener(\"keydown\", (ev) => {\n    const open = !!list && !list.hidden;\n    if (ev.key === \"ArrowDown\" || ev.key === \"ArrowUp\") {\n      if (!list || !suggestions.length) return;\n      ev.preventDefault();\n      if (!open) { update(); if (!shown.length) return; setActive(ev.key === \"ArrowDown\" ? 0 : shown.length - 1); return; }\n      const n = shown.length;\n      setActive(ev.key === \"ArrowDown\" ? (active + 1) % n : (active - 1 + n) % n);\n    } else if (ev.key === \"Enter\" && !ev.isComposing) {\n      if (open && active >= 0) { ev.preventDefault(); choose(active); }\n      else if (cfg.enterNext) { ev.preventDefault(); closeList(); tfFocusNext(input); }\n    } else if (ev.key === \"Escape\") {\n      if (open) { ev.preventDefault(); ev.stopPropagation(); closeList(); }\n    } else if (ev.key === \"Tab\") {\n      if (open && active >= 0) choose(active); else closeList();\n    }\n  });\n\n  input.addEventListener(\"focus\", () => { if (cfg.selectOnFocus) setTimeout(() => { try { input.select(); } catch { /* ignoré */ } }, 0); });\n  input.addEventListener(\"blur\", () => {\n    closeList();\n    if (cfg.trim || cfg.collapseSpaces) {\n      const cleaned = normalizeSpaces(input.value, { trim: !!cfg.trim, collapseSpaces: !!cfg.collapseSpaces });\n      if (cleaned !== input.value) setValue(cleaned);\n    }\n  });\n\n  if (clear) {\n    // mousedown : évite que le champ perde puis retrouve le focus (et referme la liste) avant le clic.\n    clear.addEventListener(\"mousedown\", (ev) => ev.preventDefault());\n    clear.addEventListener(\"click\", () => {\n      closeList();\n      setValue(\"\");\n      input.focus();\n    });\n  }\n  refresh();\n}\n\n/** Active tous les champs de texte présents sous `root` (idempotent). */\nfunction hydrateTextFields(root            , hooks                 = {}, widgetIdOf                                     = (el) => { const w = el.closest             (\"[data-widget]\"); return w ? w.dataset.widget || null : null; })       {\n  root.querySelectorAll             (\"[data-textfield-root]\").forEach((el) => {\n    if (el.getAttribute(\"data-tf-bound\") === \"1\") return;\n    el.setAttribute(\"data-tf-bound\", \"1\");\n    tfBind(el, widgetIdOf(el), hooks);\n  });\n}\n\n/** À appeler après une modification de la valeur par le code (compteur à jour). */\nfunction refreshTextFields(root            )       {\n  root.querySelectorAll             (\"[data-textfield-root]\").forEach((el) => { const fn = tfRefreshers.get(el); if (fn) fn(); });\n}\n\n\nfunction start() { hydrateTextFields(document); }\nif (document.readyState === \"loading\") document.addEventListener(\"DOMContentLoaded\", start); else start();\n})();\n";
/** Feuille de style des champs de texte (à ajouter à site.css). */
export const TEXTFIELD_CSS = "/* BERKIOS GRAPHIC — champ de texte simple moderne (TextField).\n   Partagé par le Studio et le site web (le générateur de site reprend ce fichier tel quel).\n   Variables : --tf-bg --tf-fg --tf-bd --tf-bw --tf-r --tf-fs --tf-fw --tf-accent --tf-align --tf-ls (posées par le HTML du champ). */\n.tf-root { --tf-muted: color-mix(in srgb, var(--tf-fg, #182230) 55%, transparent); --tf-error: #d92d20; --tf-pad: 12px; --tf-min: 40px;\n  display: flex; flex-direction: column; gap: 4px; box-sizing: border-box; width: 100%; min-width: 0; max-width: 100%; position: relative;\n  font-size: var(--tf-fs, 14px); font-weight: var(--tf-fw, 400); color: var(--tf-fg, #182230); container-type: inline-size; container-name: tf; }\n.tf-root.tf-sm { --tf-pad: 8px; --tf-min: 32px; }\n.tf-root.tf-lg { --tf-pad: 16px; --tf-min: 52px; font-size: calc(var(--tf-fs, 14px) * 1.1); }\n.tf-root.tf-label-floating { --tf-min: 46px; }\n.tf-root.tf-label-floating.tf-sm { --tf-min: 40px; }\n.tf-root.tf-label-floating.tf-lg { --tf-min: 58px; }\n\n.tf-label { flex: 0 0 auto; font-size: .86em; font-weight: 600; color: var(--tf-fg, #182230); line-height: 1.3; }\n.tf-req { color: var(--tf-error); }\n\n.tf-frame { position: relative; display: flex; align-items: stretch; flex: 1 1 auto; min-height: var(--tf-min); min-width: 0; box-sizing: border-box;\n  background: var(--tf-bg, #fff); border: var(--tf-bw, 1px) solid var(--tf-bd, #cbd5e1); border-radius: var(--tf-r, 8px);\n  transition: border-color .15s ease, box-shadow .15s ease, background-color .15s ease; }\n.tf-root:not(:has(.tf-label)) .tf-frame { flex: 1 1 auto; }\n.tf-frame:hover { border-color: color-mix(in srgb, var(--tf-bd, #cbd5e1) 60%, var(--tf-fg, #182230)); }\n.tf-frame:focus-within { border-color: var(--tf-accent, #2563eb); box-shadow: 0 0 0 3px color-mix(in srgb, var(--tf-accent, #2563eb) 22%, transparent); }\n.tf-frame:has(.tf-input[aria-invalid=\"true\"]) { border-color: var(--tf-error); box-shadow: 0 0 0 3px color-mix(in srgb, var(--tf-error) 16%, transparent); }\n.tf-frame:has(.tf-input[aria-invalid=\"true\"]:focus) { box-shadow: 0 0 0 3px color-mix(in srgb, var(--tf-error) 28%, transparent); }\n\n/* Variantes */\n.tf-filled .tf-frame { background: color-mix(in srgb, var(--tf-fg, #182230) 6%, var(--tf-bg, #fff)); border-color: transparent; border-bottom: max(2px, var(--tf-bw, 1px)) solid var(--tf-bd, #cbd5e1); border-radius: var(--tf-r, 8px) var(--tf-r, 8px) 0 0; }\n.tf-filled .tf-frame:focus-within { box-shadow: none; border-bottom-color: var(--tf-accent, #2563eb); background: color-mix(in srgb, var(--tf-accent, #2563eb) 8%, var(--tf-bg, #fff)); }\n.tf-filled .tf-frame:has(.tf-input[aria-invalid=\"true\"]) { box-shadow: none; border-bottom-color: var(--tf-error); }\n.tf-underline .tf-frame { background: transparent; border-color: transparent; border-bottom: max(1px, var(--tf-bw, 1px)) solid var(--tf-bd, #cbd5e1); border-radius: 0; }\n.tf-underline .tf-frame:focus-within { box-shadow: none; border-bottom: max(2px, var(--tf-bw, 1px)) solid var(--tf-accent, #2563eb); }\n.tf-underline .tf-frame:has(.tf-input[aria-invalid=\"true\"]) { box-shadow: none; border-bottom-color: var(--tf-error); }\n.tf-pill .tf-frame { padding-inline: 4px; }\n\n/* Effets du cadre */\n.tf-fx-shadow .tf-frame { box-shadow: 0 4px 14px rgba(16, 24, 40, .16); }\n.tf-fx-shadow .tf-frame:focus-within { box-shadow: 0 6px 18px rgba(16, 24, 40, .22), 0 0 0 3px color-mix(in srgb, var(--tf-accent, #2563eb) 22%, transparent); }\n.tf-fx-glow .tf-frame { box-shadow: 0 0 12px color-mix(in srgb, var(--tf-accent, #2563eb) 45%, transparent); }\n.tf-fx-glow .tf-frame:focus-within { box-shadow: 0 0 18px color-mix(in srgb, var(--tf-accent, #2563eb) 70%, transparent), 0 0 0 3px color-mix(in srgb, var(--tf-accent, #2563eb) 25%, transparent); }\n\n/* Zone de saisie */\n.tf-field { position: relative; flex: 1 1 auto; display: flex; align-items: stretch; min-width: 0; }\n.tf-root .tf-input { flex: 1 1 auto; width: 100%; min-width: 0; box-sizing: border-box; margin: 0; border: 0; border-radius: inherit; outline: 0; background: transparent; color: inherit;\n  font: inherit; text-align: var(--tf-align, left); letter-spacing: var(--tf-ls, 0); padding: 0 var(--tf-pad, 12px); text-overflow: ellipsis; appearance: none; -webkit-appearance: none; }\n.tf-input[type=\"search\"]::-webkit-search-cancel-button { display: none; }\n.tf-input::placeholder { color: var(--tf-muted); opacity: 1; }\n.tf-input:disabled { cursor: not-allowed; }\n.tf-root.is-disabled { opacity: .55; }\n.tf-root.is-readonly .tf-frame { background: color-mix(in srgb, var(--tf-fg, #182230) 4%, var(--tf-bg, #fff)); }\n.tf-root.is-readonly .tf-input { cursor: default; }\n.tf-lead + .tf-field .tf-input, .tf-prefix + .tf-field .tf-input { padding-inline-start: 4px; }\n.tf-field:has(~ .tf-suffix) .tf-input, .tf-field:has(~ .tf-trail) .tf-input { padding-inline-end: 4px; }\n/* Le champ occupe toute la hauteur du cadre (texte centré verticalement). */\n.tf-root .tf-input { align-self: stretch; min-height: calc(var(--tf-min) - 2 * var(--tf-bw, 1px)); }\n\n.tf-icon, .tf-prefix, .tf-suffix { display: inline-flex; align-items: center; flex: 0 0 auto; color: var(--tf-muted); user-select: none; white-space: nowrap; }\n.tf-icon { padding-inline: var(--tf-pad, 12px) 0; font-size: 1.15em; line-height: 1; }\n.tf-trail { padding-inline: 0 var(--tf-pad, 12px); }\n.tf-lead .berkios-icon, .tf-lead .widget-content-icon { font-size: 1.1em; }\n.tf-prefix { padding-inline-start: var(--tf-pad, 12px); }\n.tf-lead ~ .tf-prefix { padding-inline-start: 6px; }\n.tf-suffix { padding-inline-end: var(--tf-pad, 12px); }\n.tf-field ~ .tf-suffix { padding-inline-start: 4px; }\n\n/* Libellé flottant : placé après le champ pour que les sélecteurs ~ suivent l'état du champ. */\n.tf-float { position: absolute; inset-inline: var(--tf-pad, 12px); top: 50%; transform: translateY(-50%); pointer-events: none; color: var(--tf-muted);\n  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transform-origin: left top; transition: top .14s ease, transform .14s ease, font-size .14s ease, color .14s ease; max-width: calc(100% - 2 * var(--tf-pad, 12px)); }\n.tf-lead ~ .tf-field .tf-float, .tf-prefix ~ .tf-field .tf-float { inset-inline-start: 4px; }\n.tf-root.tf-label-floating .tf-input { padding-top: 1.15em; }\n.tf-label-floating .tf-input::placeholder { color: transparent; }\n.tf-label-floating .tf-input:focus::placeholder { color: var(--tf-muted); }\n.tf-label-floating .tf-input:focus ~ .tf-float,\n.tf-label-floating .tf-input:not(:placeholder-shown) ~ .tf-float,\n.tf-label-floating .tf-input:-webkit-autofill ~ .tf-float { top: 5px; transform: none; font-size: .74em; line-height: 1.2; }\n.tf-label-floating .tf-input:focus ~ .tf-float { color: var(--tf-accent, #2563eb); }\n.tf-label-floating .tf-input[aria-invalid=\"true\"] ~ .tf-float { color: var(--tf-error); }\n.tf-label-floating .tf-prefix, .tf-label-floating .tf-suffix { align-self: flex-end; padding-bottom: .3em; }\n.tf-label-floating:not(:has(.tf-input:focus)):has(.tf-input:placeholder-shown) .tf-prefix,\n.tf-label-floating:not(:has(.tf-input:focus)):has(.tf-input:placeholder-shown) .tf-suffix { opacity: 0; }\n.tf-label-floating .tf-prefix, .tf-label-floating .tf-suffix { transition: opacity .12s ease; }\n\n/* Bouton d'effacement : visible seulement quand le champ n'est pas vide (CSS pur, suit aussi les changements faits par le code). */\n.tf-clear { flex: 0 0 auto; align-self: center; width: 22px; height: 22px; margin-inline-end: 6px; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--tf-fg, #182230) 10%, transparent); color: var(--tf-muted);\n  font: 700 15px/1 system-ui, sans-serif; cursor: pointer; display: none; align-items: center; justify-content: center; }\n.tf-input:not(:placeholder-shown) ~ .tf-clear { display: inline-flex; }\n.tf-clear:hover { background: color-mix(in srgb, var(--tf-fg, #182230) 20%, transparent); color: var(--tf-fg, #182230); }\n.tf-clear:focus-visible { outline: 2px solid var(--tf-accent, #2563eb); outline-offset: 1px; }\n.tf-field { order: 0; }\n.tf-clear { order: 2; }\n.tf-root .tf-input { order: 1; }\n.tf-root .tf-input[aria-invalid=\"true\"] { outline: 0; }\n\n/* Pied : aide + compteur ; le message de validation prend la place de l'aide. */\n.tf-foot { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; min-height: 1.2em; font-size: .78em; color: var(--tf-muted); line-height: 1.3; padding-inline: 2px; }\n.tf-helper { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }\n.tf-counter { flex: 0 0 auto; margin-inline-start: auto; font-variant-numeric: tabular-nums; }\n.tf-root.is-near-limit .tf-counter { color: #b54708; font-weight: 600; }\n.tf-root .validation-message { position: absolute; inset-inline: 2px; top: calc(100% + 4px); margin: 0; color: var(--tf-error); font-size: .78em; line-height: 1.3; background: var(--tf-bg, #fff); z-index: 1; pointer-events: none; }\n.tf-root .validation-message:empty, .tf-root .validation-message[hidden] { display: none; }\n.tf-root:has(.validation-message:not(:empty):not([hidden])) .tf-helper { visibility: hidden; }\n/* Sans pied, le message de validation déborde sous le champ : on réserve sa place seulement quand il apparaît. */\n.tf-root:not(:has(.tf-foot)):has(.validation-message:not(:empty):not([hidden])) { padding-bottom: 1.4em; }\n.tf-root:not(:has(.tf-foot)) .validation-message { top: calc(100% - 1.2em); }\n\n/* Suggestions */\n.tf-list { position: absolute; z-index: 30; inset-inline: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow: auto;\n  background: var(--tf-bg, #fff); color: var(--tf-fg, #182230); border: 1px solid color-mix(in srgb, var(--tf-fg, #182230) 18%, transparent); border-radius: calc(min(var(--tf-r, 8px), 14px)); box-shadow: 0 12px 28px rgba(16, 24, 40, .22); }\n.tf-list[hidden] { display: none; }\n.tf-list li { padding: 8px 10px; border-radius: 6px; cursor: pointer; font-size: 1em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.tf-list li mark { background: transparent; color: var(--tf-accent, #2563eb); font-weight: 700; padding: 0; }\n.tf-list li:hover, .tf-list li.is-active { background: color-mix(in srgb, var(--tf-accent, #2563eb) 14%, transparent); }\n\n/* Réactif : dans un champ étroit, on garde l'essentiel. */\n@container tf (max-width: 220px) {\n  .tf-root { --tf-pad: 8px; }\n  .tf-counter { display: none; }\n  .tf-trail { display: none; }\n  .tf-suffix { max-width: 4.5em; overflow: hidden; text-overflow: ellipsis; }\n}\n@container tf (max-width: 150px) {\n  .tf-icon, .tf-prefix { display: none; }\n  .tf-clear { width: 18px; height: 18px; margin-inline-end: 4px; }\n}\n@media (pointer: coarse) {\n  .tf-root { --tf-min: max(var(--tf-min), 44px); }\n  .tf-root .tf-input { font-size: max(16px, var(--tf-fs, 14px)); } /* évite le zoom automatique des navigateurs mobiles */\n  .tf-clear { width: 28px; height: 28px; }\n  .tf-list li { padding: 12px 10px; }\n}\n@media (prefers-reduced-motion: reduce) { .tf-frame, .tf-float, .tf-prefix, .tf-suffix { transition: none; } }\n@media (forced-colors: active) {\n  .tf-frame { border-color: CanvasText; }\n  .tf-frame:focus-within { outline: 2px solid Highlight; }\n}\n\n/* Le thème sombre d'exécution du Studio colore tous les <input> : celui-ci reste transparent dans son cadre. */\n#canvas .tf-root .tf-input, #canvas.runtime-theme-dark .tf-root .tf-input { background-color: transparent; border: 0; box-shadow: none; }\n\n/* v0.7.345 — en création, le champ se déplace à la souris : le composant entier (et non l'<input> interne, désactivé,\n   en lecture seule ou avec du texte sélectionné) reçoit l'appui. En aperçu, tout reste interactif. */\n.canvas:not(.preview) .tf-body,\n.canvas:not(.preview) .tf-body * { pointer-events: none; }\n.canvas:not(.preview) .widget:has(> .tf-body) { cursor: move; }\n.tf-site { margin: 6px 0; }\n.tf-site .tf-input { font-family: inherit; }\n";
