// BERKIOS GRAPHIC Studio — import d'un document Word (.docx) dans la zone de texte, mise en forme conservée.
// Sans dépendance ni DOM : lecture de l'archive ZIP (DecompressionStream) puis de word/document.xml.
// Repris : alignement, retraits, espacements, interligne, police, taille, couleur, surlignage, gras, italique,
// souligné, barré, exposant/indice, tabulations, sauts de ligne, puces. Non repris : images, colonnes, en-têtes ;
// le texte des tableaux est repris paragraphe par paragraphe.

interface Xml { name: string; attrs: Record<string, string>; children: Xml[]; text: string }

const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, n: string) => {
  if (n[0] === "#") { const c = n[1].toLowerCase() === "x" ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : all; }
  return ({ amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" } as Record<string, string>)[n.toLowerCase()];
});
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function parseXml(source: string): Xml {
  const root: Xml = { name: "", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    if (m[5] !== undefined) { stack[stack.length - 1].text += decode(m[5]); continue; }
    if (!m[2]) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const node: Xml = { name: m[2], attrs: {}, children: [], text: "" };
    for (const a of m[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]] = decode(a[2] ?? a[3]);
    stack[stack.length - 1].children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}

const child = (n: Xml | undefined, name: string) => n?.children.find((c) => c.name === name);
const all = (n: Xml, name: string, out: Xml[] = []): Xml[] => { for (const c of n.children) { if (c.name === name) out.push(c); else all(c, name, out); } return out; };

const MAX_ENTRY = 20_000_000;
/** Extrait les fichiers demandés d'une archive ZIP. */
async function unzip(data: Uint8Array, wanted: readonly string[]): Promise<Map<string, string>> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let end = data.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Ce fichier n'est pas un document Word (.docx).");
  const out = new Map<string, string>();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(data.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!wanted.includes(name)) continue;
    if (size > MAX_ENTRY) throw new Error("Document trop volumineux.");
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const body = data.slice(start, start + packed);
    const bytes = method === 0 ? body : new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    out.set(name, new TextDecoder().decode(bytes));
  }
  return out;
}

/** Propriétés Word à plat : « w:ind » -> attributs. Les niveaux plus précis écrasent les styles. */
type Props = Record<string, Record<string, string>>;
function merge(into: Props, node: Xml | undefined): Props {
  for (const c of node?.children ?? []) {
    if (c.name === "w:rPr" || c.name === "w:pPr") continue;
    const attrs = { ...c.attrs };
    // « firstLine » et « hanging » s'excluent ; le dernier niveau l'emporte.
    const prev = { ...into[c.name] };
    if (c.name === "w:ind" && ("w:firstLine" in attrs || "w:hanging" in attrs)) { delete prev["w:firstLine"]; delete prev["w:hanging"]; }
    into[c.name] = { ...prev, ...attrs };
  }
  return into;
}

const HIGHLIGHT: Record<string, string> = { yellow: "#ffff00", green: "#00ff00", cyan: "#00ffff", magenta: "#ff00ff", blue: "#0000ff", red: "#ff0000", darkBlue: "#000080", darkCyan: "#008080", darkGreen: "#008000", darkMagenta: "#800080", darkRed: "#800000", darkYellow: "#808000", darkGray: "#808080", lightGray: "#c0c0c0", black: "#000000" };
const on = (p: Props, name: string) => Boolean(p[name]) && !["0", "false", "none"].includes(p[name]["w:val"] ?? "");
const twips = (v: string | undefined) => (v === undefined ? 0 : Number(v) / 20 || 0); // points
const pt = (n: number) => `${Math.round(n * 100) / 100 || 0}pt`;

function runStyle(p: Props): string {
  const css: string[] = [];
  const font = p["w:rFonts"]?.["w:ascii"];
  if (font && /^[A-Za-z0-9 _-]{1,60}$/.test(font)) css.push(`font-family:'${font}'`);
  const size = Number(p["w:sz"]?.["w:val"]) / 2;
  if (size > 0) css.push(`font-size:${pt(size)}`);
  const color = p["w:color"]?.["w:val"];
  if (color && /^[0-9a-f]{6}$/i.test(color)) css.push(`color:#${color.toLowerCase()}`);
  const hl = HIGHLIGHT[p["w:highlight"]?.["w:val"] ?? ""];
  if (hl) css.push(`background-color:${hl}`);
  if (on(p, "w:b")) css.push("font-weight:bold");
  if (on(p, "w:i")) css.push("font-style:italic");
  const deco = [on(p, "w:u") ? "underline" : "", on(p, "w:strike") ? "line-through" : ""].filter(Boolean).join(" ");
  if (deco) css.push(`text-decoration-line:${deco}`);
  return css.join(";");
}

/** Convertit un fichier .docx en HTML de la zone de texte (un <p> par paragraphe Word). */
export async function docxToHtml(data: Uint8Array): Promise<string> {
  const files = await unzip(data, ["word/document.xml", "word/styles.xml", "word/numbering.xml"]);
  const main = files.get("word/document.xml");
  if (!main) throw new Error("Ce fichier n'est pas un document Word (.docx).");

  const styles = new Map<string, Xml>();
  const styleRoot = parseXml(files.get("word/styles.xml") ?? "");
  let defaultStyle = "";
  for (const s of all(styleRoot, "w:style")) {
    styles.set(s.attrs["w:styleId"], s);
    if (s.attrs["w:type"] === "paragraph" && s.attrs["w:default"] === "1") defaultStyle = s.attrs["w:styleId"];
  }
  const chain = (id: string | undefined) => {
    const out: Xml[] = [];
    for (let s = styles.get(id ?? ""); s && out.length < 20 && !out.includes(s); s = styles.get(child(s, "w:basedOn")?.attrs["w:val"] ?? "")) out.unshift(s);
    return out;
  };
  const defaults = all(styleRoot, "w:docDefaults")[0];
  const numbering = parseXml(files.get("word/numbering.xml") ?? "");
  const listOf = (numId: string, level: string) => {
    const num = all(numbering, "w:num").find((n) => n.attrs["w:numId"] === numId);
    const abs = child(num, "w:abstractNumId")?.attrs["w:val"];
    const lvl = all(numbering, "w:abstractNum").find((n) => n.attrs["w:abstractNumId"] === abs)?.children.find((c) => c.name === "w:lvl" && c.attrs["w:ilvl"] === level);
    return { pPr: child(lvl, "w:pPr"), bullet: child(lvl, "w:numFmt")?.attrs["w:val"] === "bullet" };
  };

  const counters = new Map<string, number>();
  const paragraphs = all(parseXml(main), "w:p").map((p) => {
    const own = child(p, "w:pPr");
    const styleId = child(own, "w:pStyle")?.attrs["w:val"] ?? defaultStyle;
    const pPr: Props = {}, base: Props = {};
    merge(pPr, child(child(defaults, "w:pPrDefault"), "w:pPr"));
    merge(base, child(child(defaults, "w:rPrDefault"), "w:rPr"));
    for (const s of chain(styleId)) { merge(pPr, child(s, "w:pPr")); merge(base, child(s, "w:rPr")); }
    const numPr = child(own, "w:numPr");
    const numId = child(numPr, "w:numId")?.attrs["w:val"];
    let prefix = "";
    if (numId && numId !== "0") {
      const level = child(numPr, "w:ilvl")?.attrs["w:val"] ?? "0";
      const list = listOf(numId, level);
      merge(pPr, list.pPr);
      const key = `${numId}/${level}`;
      counters.set(key, (counters.get(key) ?? 0) + 1);
      prefix = list.bullet ? "•\t" : `${counters.get(key)}.\t`;
    }
    merge(pPr, own);

    const runs: { style: string; vert: string; html: string }[] = [];
    for (const r of all(p, "w:r")) {
      const rPr = child(r, "w:rPr");
      const props: Props = {};
      for (const [k, v] of Object.entries(base)) props[k] = { ...v };
      for (const s of chain(child(rPr, "w:rStyle")?.attrs["w:val"])) merge(props, child(s, "w:rPr"));
      merge(props, rPr);
      if (on(props, "w:vanish")) continue;
      const html = r.children.map((c) => c.name === "w:t" ? escape(c.text) : c.name === "w:tab" ? "\t" : c.name === "w:br" || c.name === "w:cr" ? "<br>" : c.name === "w:noBreakHyphen" ? "\u2011" : "").join("");
      if (!html) continue;
      const vert = props["w:vertAlign"]?.["w:val"] === "superscript" ? "sup" : props["w:vertAlign"]?.["w:val"] === "subscript" ? "sub" : "";
      const style = runStyle(props);
      const last = runs[runs.length - 1];
      if (last && last.style === style && last.vert === vert) last.html += html; else runs.push({ style, vert, html });
    }

    const ind = pPr["w:ind"] ?? {};
    const left = twips(ind["w:left"] ?? ind["w:start"]);
    const indent = ind["w:hanging"] !== undefined ? -twips(ind["w:hanging"]) : twips(ind["w:firstLine"]);
    return { pPr, styleId, base, runs, prefix, left, indent, right: twips(ind["w:right"] ?? ind["w:end"]) };
  });

  // Word permet de déborder dans la marge de la page (retraits négatifs). La zone de texte n'a pas de marge :
  // tout est décalé d'autant pour que rien ne soit coupé, les retraits relatifs restant identiques.
  const shift = -Math.min(0, ...paragraphs.filter((p) => p.runs.length).map((p) => Math.min(p.left, p.left + p.indent)));
  const ALIGN: Record<string, string> = { left: "left", start: "left", center: "center", right: "right", end: "right", both: "justify", distribute: "justify" };

  return paragraphs.map((p, i) => {
    const spacing = p.pPr["w:spacing"] ?? {};
    const contextual = on(p.pPr, "w:contextualSpacing");
    const before = contextual && paragraphs[i - 1]?.styleId === p.styleId ? 0 : twips(spacing["w:before"]);
    const after = contextual && paragraphs[i + 1]?.styleId === p.styleId ? 0 : twips(spacing["w:after"]);
    const css = [
      `text-align:${ALIGN[p.pPr["w:jc"]?.["w:val"] ?? ""] ?? "left"}`,
      `margin-left:${pt(Math.max(0, p.left + shift))}`,
      `text-indent:${pt(p.indent)}`,
    ];
    if (p.right > 0) css.push(`margin-right:${pt(p.right)}`);
    if (before) css.push(`margin-top:${pt(before)}`);
    if (after) css.push(`margin-bottom:${pt(after)}`);
    const line = Number(spacing["w:line"]);
    if (line > 0 && (spacing["w:lineRule"] ?? "auto") === "auto") css.push(`line-height:${Math.round((line / 240) * 120) / 100}`);
    const mark = runStyle(p.base);
    const size = /font-size:[^;]+/.exec(p.runs[0]?.style || mark)?.[0];
    if (size) css.push(size);
    const body = p.runs.map((r) => {
      const inner = r.vert ? `<${r.vert}>${r.html}</${r.vert}>` : r.html;
      return r.style ? `<span style="${r.style}">${inner}</span>` : inner;
    }).join("");
    return `<p style="${css.join(";")}">${body ? p.prefix + body : "<br>"}</p>`;
  }).join("");
}
