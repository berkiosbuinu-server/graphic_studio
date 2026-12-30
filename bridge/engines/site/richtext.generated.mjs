// Généré depuis studio/src/model/rich-text.ts
/** Texte riche d'un composant : style lettre par lettre + image placée autour du texte. */
export const RT_POSITIONS = ["left", "right", "top", "bottom", "behind"]         ;
                                                       
                                                                                                                                             
                                                                     
                                                                                         
                                                                          

export const RT_FONTS = ["Arial", "Arial Black", "Verdana", "Georgia", "Times New Roman", "Courier New", "Trebuchet MS", "Impact", "Comic Sans MS"];
const COLOR = /^#[0-9a-f]{6}$/i;
const IMAGE = /^data:image\/(png|jpeg|gif|webp|bmp);base64,[a-z0-9+/=]+$/i;
// Chemin d'image : dossier assets/ ou chemin complet, résolu à la compilation.
const PATH = /^(assets\/(?!.*\.\.)|[a-z]:[\\/]|\/)[^"<>|?*]+\.(png|jpe?g|gif|webp|bmp)$/i;
export const isImagePath = (s        ) => PATH.test(s);
export let resolveImage = (src        )         => src;
export function setImageResolver(resolver                         )       { resolveImage = resolver; }
const clamp = (v         , min        , max        , d        ) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;

function cleanStyle(r                         )          {
  return {
    ...(typeof r.size === "number" ? { size: clamp(r.size, 6, 200, 14) } : {}),
    ...(typeof r.color === "string" && COLOR.test(r.color) ? { color: r.color } : {}),
    ...(typeof r.bg === "string" && COLOR.test(r.bg) ? { bg: r.bg } : {}),
    ...(typeof r.font === "string" && RT_FONTS.includes(r.font) ? { font: r.font } : {}),
    ...(r.bold === true ? { bold: true } : {}), ...(r.italic === true ? { italic: true } : {}), ...(r.underline === true ? { underline: true } : {}),
  };
}

export function normalizeRichText(raw         )                       {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw                       ;
  const base = typeof r.base === "string" ? r.base.slice(0, 2000) : "";
  const runs          = (Array.isArray(r.runs) ? r.runs : []).slice(0, 500)
    .filter((x     ) => x && Number.isInteger(x.start) && Number.isInteger(x.end) && x.start >= 0 && x.end > x.start && x.end <= base.length)
    .map((x     ) => ({ start: x.start, end: x.end, ...cleanStyle(x) }));
  const i = r.image;
  const image                      = i && typeof i.src === "string" && (IMAGE.test(i.src) || PATH.test(i.src))
    ? { src: i.src, position: RT_POSITIONS.includes(i.position) ? i.position : "left", size: clamp(i.size, 8, 800, 32), gap: clamp(i.gap, 0, 80, 8) } : undefined;
  return runs.length || image ? { base, runs, ...(image ? { image } : {}) } : undefined;
}

/** Style de chaque unité de texte ; suit les lettres quand le texte du composant est modifié. */
export function charStyles(text        , rt           )            {
  const old = rt?.base ?? text;
  const styles            = Array.from({ length: old.length }, () => ({}));
  for (const { start, end, ...s } of rt?.runs ?? []) for (let i = start; i < end && i < old.length; i++) styles[i] = { ...styles[i], ...s };
  if (old === text) return styles;
  let a = 0; while (a < old.length && a < text.length && old[a] === text[a]) a++;
  let b = 0; while (b < old.length - a && b < text.length - a && old[old.length - 1 - b] === text[text.length - 1 - b]) b++;
  return Array.from({ length: text.length }, (_, i) => i < a ? styles[i]  : i >= text.length - b ? styles[i - text.length + old.length]  : {});
}

/** Applique un style à la sélection (patch null = effacer le style). */
export function applyStyle(text        , rt                      , start        , end        , patch                )                       {
  const styles = charStyles(text, rt);
  for (let i = start; i < end && i < text.length; i++) styles[i] = patch ? { ...styles[i], ...patch } : {};
  const runs          = [];
  let last = "";
  styles.forEach((s, i) => {
    const key = JSON.stringify(cleanStyle(s                           ));
    if (key === "{}") { last = ""; return; }
    if (key === last) runs[runs.length - 1] .end = i + 1; else runs.push({ start: i, end: i + 1, ...JSON.parse(key) });
    last = key;
  });
  return normalizeRichText({ base: text, runs, image: rt?.image });
}

const escHtml = (s        ) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const css = (s         ) => [s.size && `font-size:${s.size}px`, s.color && `color:${s.color}`, s.bg && `background:${s.bg}`,
  s.font && `font-family:'${s.font}'`, s.bold && "font-weight:bold", s.italic && "font-style:italic", s.underline && "text-decoration:underline"].filter(Boolean).join(";");

export function richTextHtml(text        , rt           )         {
  const styles = charStyles(text, rt);
  let html = "", chunk = "", current = "", i = 0;
  const flush = () => { if (chunk) html += current ? `<span style="${current}">${chunk}</span>` : chunk; chunk = ""; };
  for (const ch of text) { // par point de code : un emoji n'est jamais coupé
    const next = css(styles[i] ?? {});
    if (next !== current) { flush(); current = next; }
    chunk += ch === "\n" ? "<br>" : escHtml(ch);
    i += ch.length;
  }
  flush();
  const body = `<span style="display:inline-block;white-space:pre-wrap">${html}</span>`;
  const img = rt?.image;
  if (!img) return body;
  if (img.position === "behind") return `<span style="display:inline-grid;place-items:center"><img src="${escHtml(resolveImage(img.src))}" alt="" style="grid-area:1/1;width:${img.size}px;height:auto;pointer-events:none"><span style="grid-area:1/1;position:relative">${body}</span></span>`;
  const dir = { left: "row", right: "row-reverse", top: "column", bottom: "column-reverse" }[img.position];
  return `<span style="display:inline-flex;flex-direction:${dir};align-items:center;gap:${img.gap}px;vertical-align:middle"><img src="${escHtml(resolveImage(img.src))}" alt="" style="width:${img.size}px;height:auto;pointer-events:none">${body}</span>`;
}

const word = (s        ) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Commande « style-lettres » : positions « 1 », « 2:5 » (à partir de 1) ou « tout ». */
export function styleByCode(text        , rt                      , positions        , prop        , value        )                       {
  const chars = Array.from(text);
  const m = /^(\d+)(?::(\d+))?$/.exec(positions.trim());
  if (!m && word(positions) !== "tout") throw new Error("Positions attendues : « 1 », « 2:5 » ou « tout ».");
  const first = m ? Number(m[1]) : 1, last = m ? Number(m[2] ?? m[1]) : chars.length;
  if (first < 1 || last < first) throw new Error("Positions invalides.");
  const at = (n        ) => chars.slice(0, n).join("").length;
  const key = word(prop), on = !["faux", "non", "0"].includes(word(value));
  const patches                          = { taille: { size: Number(value) }, couleur: { color: value }, surlignage: { bg: value }, police: { font: value }, gras: { bold: on }, italique: { italic: on }, souligne: { underline: on } };
  if (key !== "effacer" && !patches[key]) throw new Error("Propriété attendue : taille, couleur, surlignage, police, gras, italique, souligne ou effacer.");
  if (key === "taille" && !(Number(value) > 0)) throw new Error("La taille doit être un nombre.");
  if ((key === "couleur" || key === "surlignage") && !COLOR.test(value)) throw new Error("Couleur attendue au format #rrggbb.");
  if (key === "police" && !RT_FONTS.includes(value)) throw new Error(`Police inconnue. Choix : ${RT_FONTS.join(", ")}.`);
  return applyStyle(text, rt, at(first - 1), at(last), key === "effacer" ? null : patches[key] );
}

/** Commande « image-texte » : position, taille, espace ou retirer. */
export function imageByCode(rt                      , prop        , value        , text = "")                       {
  if (word(prop) === "source") {
    const next = normalizeRichText({ base: rt?.base ?? text, runs: rt?.runs ?? [], image: { position: "left", size: 32, gap: 8, ...rt?.image, src: value } });
    if (!next?.image || next.image.src !== value) throw new Error("Source attendue : nom d'un composant Image contenant un fichier.");
    return next;
  }
  if (!rt?.image) throw new Error("Ce composant n'a pas d'image : ajoutez-la d'abord dans les propriétés.");
  const key = word(prop);
  const positions                             = { gauche: "left", droite: "right", haut: "top", bas: "bottom", fond: "behind" };
  if (key === "retirer") return normalizeRichText({ ...rt, image: undefined });
  const patch = key === "position" ? { position: positions[word(value)] } : key === "taille" ? { size: Number(value) } : key === "espace" ? { gap: Number(value) } : null;
  if (!patch || Object.values(patch).some((v) => v === undefined || Number.isNaN(v))) throw new Error("Usage : position gauche|droite|haut|bas|fond, taille N, espace N ou retirer.");
  return normalizeRichText({ ...rt, image: { ...rt.image, ...patch } });
}
