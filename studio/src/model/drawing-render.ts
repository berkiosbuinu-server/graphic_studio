// Rendu SVG des scènes de dessin — pur : produit des chaînes, ne touche ni au DOM ni au disque.
// Toutes les valeurs proviennent de sanitizeDrawingScene : couleurs « #rrggbb », nombres bornés, textes échappés ici.
import {
  checkPlacements, compileExpression, describeDrawing, round2, samplePlot, shapeAnchor, shapeBounds, textBounds, textLines,
  type DrawingRuntime, type DrawingScene, type DrawShape, type GridSettings, type PlotSettings, type PolyShape, type TextShape,
} from "./drawing.ts";

const f = (n: number): string => String(round2(n));
export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"));
}
const FONT = "Segoe UI, system-ui, -apple-system, Arial, sans-serif";

export interface DrawingRenderOptions {
  /** Identifiant du composant : sert aux attributs data-* et aux identifiants de découpe (unique par composant). */
  id?: string;
  /** Nom accessible (sinon texte alternatif de la scène, sinon résumé automatique). */
  label?: string;
  /** Aperçu : info-bulles, formes déplaçables, tracé à main levée. */
  interactive?: boolean;
  /** SVG autonome (dimensions explicites, sans attribut d'application) : export, tests. */
  standalone?: boolean;
  runtime?: DrawingRuntime;
  /** Éditeur : montre les cibles des réponses attendues. */
  showAnswers?: boolean;
  /** Taille réelle du composant (px) : sert, en mode « étiré », à garder des pointes de flèche non déformées. */
  pixelSize?: { width: number; height: number };
}

const safeId = (id: string | undefined): string => `dw-${(id || "x").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "x"}`;

// ───────────────────────── Grille ─────────────────────────
function lineRun(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= to + 1e-6 && out.length < 1200; v += step) if (v >= from - 1e-6) out.push(round2(v));
  return out;
}
const MAX_GRID_DOTS = 8000;
/** Un pas de grille qui garde au plus ~400 lignes par axe (sinon la scène deviendrait illisible et lourde). */
const effectiveStep = (step: number, extent: number): number => { let s = Math.max(step, 2); while (extent / s > 400) s *= 2; return s; };

function gridSvg(g: GridSettings, w: number, h: number): string {
  if (g.kind === "none") return "";
  const col = g.color;
  const lines = (xs: number[], ys: number[]): string => `${xs.map((x) => `M${f(x)} 0V${f(h)}`).join("")}${ys.map((y) => `M0 ${f(y)}H${f(w)}`).join("")}`;
  const stroke = (d: string, width: number, opacity = 1): string => (d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${width}" stroke-opacity="${opacity}" vector-effect="non-scaling-stroke"/>` : "");
  switch (g.kind) {
    case "square": {
      const sx = effectiveStep(g.size, w), sy = effectiveStep(g.size, h);
      return `<g class="dw-grid">${stroke(lines(lineRun(0, w, sx), lineRun(0, h, sy)), 1)}</g>`;
    }
    case "dots": {
      let sx = effectiveStep(g.size, w), sy = effectiveStep(g.size, h);
      while ((w / sx) * (h / sy) > MAX_GRID_DOTS) { sx *= 2; sy *= 2; } // au plus ~8 000 points : le SVG est régénéré à chaque mouvement dans l'éditeur
      const d = lineRun(0, w, sx).flatMap((x) => lineRun(0, h, sy).map((y) => `M${f(x)} ${f(y)}h0`)).join("");
      return `<g class="dw-grid"><path d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></g>`;
    }
    case "seyes": { // cahier Seyès : carreaux de « size » ; 3 interlignes fins entre deux lignes principales ; verticales tous les « size »
      const big = effectiveStep(g.size, Math.max(w, h)), fine = big / 4;
      const ys = lineRun(0, h, fine), main = ys.filter((_, i) => i % 4 === 0), light = ys.filter((_, i) => i % 4 !== 0);
      return `<g class="dw-grid">${stroke(lines([], light), 0.8, 0.7)}${stroke(lines(lineRun(0, w, big), main), 1.4)}</g>`;
    }
    case "millimeter": { // papier millimétré : « size » = 1 cm ; traits de 1 mm, 5 mm et 1 cm
      const cm = effectiveStep(g.size, Math.max(w, h)), mm = cm / 10;
      const all = (step: number): [number[], number[]] => [lineRun(0, w, step), lineRun(0, h, step)];
      const [mx, my] = all(mm), [hx, hy] = all(cm / 2), [cx, cy] = all(cm);
      return `<g class="dw-grid">${stroke(lines(mx, my), 0.5, 0.55)}${stroke(lines(hx, hy), 0.9, 0.8)}${stroke(lines(cx, cy), 1.4)}</g>`;
    }
  }
}

// ───────────────────────── Repère cartésien ─────────────────────────
function tickValues(min: number, max: number, step: number): number[] {
  let s = step;
  const count = (max - min) / s;
  if (count > 200) s *= Math.ceil(count / 200);
  const out: number[] = [];
  for (let k = Math.ceil(min / s - 1e-9); k <= Math.floor(max / s + 1e-9) && out.length < 400; k++) out.push(Math.round(k * s * 1e9) / 1e9);
  return out;
}
const fmtTick = (v: number): string => String(Math.round(v * 1e6) / 1e6).replace("-0", "0");

function plotSvg(plot: PlotSettings, w: number, h: number, idp: string): string {
  const left = plot.labels ? 46 : 10, right = plot.labels ? 20 : 10, top = plot.labels ? 18 : 10, bottom = plot.labels ? 34 : 10;
  const pw = Math.max(10, w - left - right), ph = Math.max(10, h - top - bottom);
  const sx = (x: number) => left + ((x - plot.xmin) / (plot.xmax - plot.xmin)) * pw;
  const sy = (y: number) => top + ph - ((y - plot.ymin) / (plot.ymax - plot.ymin)) * ph;
  const xs = tickValues(plot.xmin, plot.xmax, plot.xstep), ys = tickValues(plot.ymin, plot.ymax, plot.ystep);
  const axisX = Math.min(Math.max(0, plot.xmin), plot.xmax), axisY = Math.min(Math.max(0, plot.ymin), plot.ymax);
  const ox = sx(axisX), oy = sy(axisY);
  let out = `<g class="dw-plot"><rect x="${f(left)}" y="${f(top)}" width="${f(pw)}" height="${f(ph)}" fill="none" stroke="#cbd5e1" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  if (plot.grid) {
    const d = xs.map((x) => `M${f(sx(x))} ${f(top)}V${f(top + ph)}`).join("") + ys.map((y) => `M${f(left)} ${f(sy(y))}H${f(left + pw)}`).join("");
    if (d) out += `<path d="${d}" fill="none" stroke="#e2e8f0" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  }
  if (plot.axes) {
    out += `<path d="M${f(left)} ${f(oy)}H${f(left + pw)}M${f(ox)} ${f(top + ph)}V${f(top)}" fill="none" stroke="#334155" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
    out += `<path d="M${f(left + pw)} ${f(oy)}l-8 -4v8zM${f(ox)} ${f(top)}l-4 8h8z" fill="#334155"/>`;
    const ticks = xs.map((x) => `M${f(sx(x))} ${f(oy - 3.5)}v7`).join("") + ys.map((y) => `M${f(ox - 3.5)} ${f(sy(y))}h7`).join("");
    if (ticks) out += `<path d="${ticks}" fill="none" stroke="#334155" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
  }
  if (plot.labels) {
    const nx = Math.max(1, Math.ceil(xs.length / 18)), ny = Math.max(1, Math.ceil(ys.length / 14));
    const lab = (t: string, x: number, y: number, anchor: string) => `<text x="${f(x)}" y="${f(y)}" font-size="12" fill="#475569" text-anchor="${anchor}">${escapeXml(t)}</text>`;
    xs.forEach((x, i) => { if (i % nx === 0 && Math.abs(x) > 1e-9) out += lab(fmtTick(x), sx(x), Math.min(oy + 17, top + ph + 16), "middle"); });
    ys.forEach((y, i) => { if (i % ny === 0 && Math.abs(y) > 1e-9) out += lab(fmtTick(y), Math.max(ox - 8, left - 4), sy(y) + 4, "end"); });
    if (xs.includes(0) && ys.includes(0)) out += lab("0", ox + 6, oy + 16, "start");
    if (plot.xLabel) out += `<text x="${f(left + pw)}" y="${f(top + ph + 30)}" font-size="13" font-style="italic" fill="#334155" text-anchor="end">${escapeXml(plot.xLabel)}</text>`;
    if (plot.yLabel) out += `<text x="${f(left + 8)}" y="${f(top + 14)}" font-size="13" font-style="italic" fill="#334155">${escapeXml(plot.yLabel)}</text>`;
  }
  const clip = `${idp}-clip`;
  out += `<clipPath id="${clip}"><rect x="${f(left)}" y="${f(top)}" width="${f(pw)}" height="${f(ph)}"/></clipPath><g clip-path="url(#${clip})">`;
  const span = plot.ymax - plot.ymin;
  const steps = Math.min(800, Math.max(100, Math.round(pw)));
  const legend: string[] = [];
  plot.functions.forEach((fn, i) => {
    const c = compileExpression(fn.expr);
    if (!c.ok) return;
    let d = "", pen = false;
    for (const p of samplePlot(c.fn, plot.xmin, plot.xmax, plot.ymin, plot.ymax, steps)) {
      if (!p) { pen = false; continue; }
      const y = Math.min(plot.ymax + span * 50, Math.max(plot.ymin - span * 50, p[1]));
      d += `${pen ? "L" : "M"}${f(sx(p[0]))} ${f(sy(y))}`;
      pen = true;
    }
    if (d) out += `<path d="${d}" fill="none" stroke="${fn.color}" stroke-width="${f(fn.width)}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
    if (plot.labels) legend.push(`<g><line x1="${f(left + pw - 118)}" y1="${f(top + 14 + i * 18)}" x2="${f(left + pw - 98)}" y2="${f(top + 14 + i * 18)}" stroke="${fn.color}" stroke-width="3" stroke-linecap="round"/><text x="${f(left + pw - 92)}" y="${f(top + 18 + i * 18)}" font-size="12" fill="#1f2937">${escapeXml(fn.label || `y = ${fn.expr}`)}</text></g>`);
  });
  out += "</g>";
  if (legend.length) {
    const longest = Math.max(...plot.functions.map((fn) => (fn.label || `y = ${fn.expr}`).length));
    const lw = Math.min(pw - 8, 38 + longest * 6.6), lx = left + pw - 118 - 8;
    out += `<rect x="${f(lx)}" y="${f(top + 3)}" width="${f(lw + 8)}" height="${f(legend.length * 18 + 6)}" rx="5" fill="#ffffff" fill-opacity="0.88" stroke="#e2e8f0" stroke-width="1" vector-effect="non-scaling-stroke"/>` + legend.join("");
  }
  for (const p of plot.points) {
    const cx = sx(p.x), cy = sy(p.y);
    if (cx < left - 1 || cx > left + pw + 1 || cy < top - 1 || cy > top + ph + 1) continue;
    out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="4.5" fill="${p.color}" stroke="#ffffff" stroke-width="1.5"/>`;
    if (p.label) out += `<text x="${f(cx + 8)}" y="${f(cy - 7)}" font-size="13" font-weight="600" fill="#1f2937" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${escapeXml(p.label)}</text>`;
  }
  return out + "</g>";
}

// ───────────────────────── Formes ─────────────────────────
function paint(s: DrawShape, stretch: boolean): string {
  const width = s.strokeWidth;
  if (s.stroke === "none" || width <= 0) return `fill="${s.fill}" stroke="none"`;
  let a = `fill="${s.fill}" stroke="${s.stroke}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round"`;
  if (s.dash === "dashed") a += ` stroke-dasharray="${f(width * 3)} ${f(width * 2)}"`;
  else if (s.dash === "dotted") a += ` stroke-dasharray="0 ${f(Math.max(width * 2, 3))}"`;
  if (stretch) a += ` vector-effect="non-scaling-stroke"`;
  return a;
}
const pointsAttr = (pts: Array<[number, number]>): string => pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");

function textSvg(s: TextShape): string {
  const lines = textLines(s), lh = s.size * 1.2;
  let out = "";
  if (s.bg) {
    const b = textBounds(s);
    out += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" rx="${f(s.size * 0.4)}" fill="${s.bg}"${s.stroke !== "none" && s.strokeWidth > 0 ? ` stroke="${s.stroke}" stroke-width="${f(s.strokeWidth)}"` : ""}/>`;
  }
  const tspans = lines.map((l, i) => `<tspan x="${f(s.x)}" dy="${i === 0 ? 0 : f(lh)}">${escapeXml(l) || "&#160;"}</tspan>`).join("");
  return `${out}<text x="${f(s.x)}" y="${f(s.y)}" font-size="${f(s.size)}" fill="${s.fill === "none" ? "#111827" : s.fill}" text-anchor="${s.anchor}"${s.bold ? ' font-weight="700"' : ""} xml:space="preserve">${tspans}</text>`;
}

/** Flèche : trait + pointe pleine. La pointe est construite en « pixels » (k = pixels par unité du dessin) puis ramenée à l'unité du dessin. */
function arrowSvg(s: { x1: number; y1: number; x2: number; y2: number; strokeWidth: number; stroke: string }, attrs: string, k: [number, number] = [1, 1]): string {
  const px1 = s.x1 * k[0], py1 = s.y1 * k[1], px2 = s.x2 * k[0], py2 = s.y2 * k[1];
  const dx = px2 - px1, dy = py2 - py1, len = Math.hypot(dx, dy);
  if (len < 1e-6) return "";
  const ux = dx / len, uy = dy / len;
  const head = Math.min(len, Math.max(10, s.strokeWidth * 4)), half = head * 0.42;
  const bx = px2 - ux * head, by = py2 - uy * head;
  const back = (x: number, y: number) => `${f(x / k[0])},${f(y / k[1])}`;
  const tri = `${back(px2, py2)} ${back(bx - uy * half, by + ux * half)} ${back(bx + uy * half, by - ux * half)}`;
  const color = s.stroke === "none" ? "#1f2937" : s.stroke;
  return `<line x1="${f(s.x1)}" y1="${f(s.y1)}" x2="${f(bx / k[0])}" y2="${f(by / k[1])}" ${attrs}/><polygon points="${tri}" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"${k[0] !== 1 || k[1] !== 1 ? ' vector-effect="non-scaling-stroke"' : ""}/>`;
}

function pinSvg(s: Extract<DrawShape, { kind: "pin" }>): string {
  const { x, y } = s;
  const body = `M${f(x)} ${f(y)}C${f(x - 6)} ${f(y - 10)} ${f(x - 12)} ${f(y - 16)} ${f(x - 12)} ${f(y - 22)}A12 12 0 1 1 ${f(x + 12)} ${f(y - 22)}C${f(x + 12)} ${f(y - 16)} ${f(x + 6)} ${f(y - 10)} ${f(x)} ${f(y)}Z`;
  let out = `<path d="${body}" fill="${s.fill}" stroke="${s.stroke === "none" ? "#ffffff" : s.stroke}" stroke-width="${f(Math.max(1, s.strokeWidth))}" stroke-linejoin="round"/><circle cx="${f(x)}" cy="${f(y - 22)}" r="4.5" fill="#ffffff"/>`;
  if (s.label) out += `<text x="${f(x + 17)}" y="${f(y - 17)}" font-size="14" font-weight="700" fill="#111827" paint-order="stroke" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round">${escapeXml(s.label)}</text>`;
  return out;
}

function shapeInner(s: DrawShape, stretch: boolean, k: [number, number]): string {
  switch (s.kind) {
    case "rect": return `<rect x="${f(s.x)}" y="${f(s.y)}" width="${f(s.w)}" height="${f(s.h)}"${s.r ? ` rx="${f(Math.min(s.r, s.w / 2, s.h / 2))}"` : ""} ${paint(s, stretch)}/>`;
    case "ellipse": return `<ellipse cx="${f(s.x + s.w / 2)}" cy="${f(s.y + s.h / 2)}" rx="${f(s.w / 2)}" ry="${f(s.h / 2)}" ${paint(s, stretch)}/>`;
    case "line": return `<line x1="${f(s.x1)}" y1="${f(s.y1)}" x2="${f(s.x2)}" y2="${f(s.y2)}" ${paint({ ...s, fill: "none" }, stretch)}/>`;
    case "arrow": return arrowSvg(s, paint({ ...s, fill: "none" }, stretch), k);
    case "polygon": return `<polygon points="${pointsAttr(s.points)}" ${paint(s, stretch)}/>`;
    case "polyline": return `<polyline points="${pointsAttr(s.points)}" ${paint(s, stretch)}/>`;
    case "path": return `<polyline points="${pointsAttr(s.points)}" ${paint({ ...s, fill: "none" }, stretch)}/>`;
    case "text": return textSvg(s);
    case "pin": return pinSvg(s);
  }
}

interface ShapeContext { stretch: boolean; k: [number, number]; interactive: boolean; runtime?: DrawingRuntime; verdict?: Record<string, boolean>; showAnswers: boolean }
function shapeSvg(s: DrawShape, ctx: ShapeContext): string {
  const off = ctx.runtime?.offsets[s.id];
  const drag = ctx.interactive && s.draggable === true;
  let attrs = ` data-shape="${escapeXml(s.id)}"`;
  if (drag) attrs += ` data-draggable="1" style="cursor:grab"`;
  if (off && (off.x || off.y)) attrs += ` transform="translate(${f(off.x)} ${f(off.y)})"`;
  if (s.opacity !== undefined) attrs += ` opacity="${f(s.opacity)}"`;
  let inner = shapeInner(s, ctx.stretch, ctx.k);
  if (ctx.verdict && s.id in ctx.verdict) {
    const b = shapeBounds(s), cy = shapeAnchor(s)[1];
    const r = Math.max(b.w, b.h) / 2 + 6;
    const col = ctx.verdict[s.id] ? "#16a34a" : "#dc2626";
    inner += `<rect x="${f(b.x - 4)}" y="${f(b.y - 4)}" width="${f(b.w + 8)}" height="${f(b.h + 8)}" rx="${f(Math.min(r, 14))}" fill="none" stroke="${col}" stroke-width="3" data-verdict="${ctx.verdict[s.id] ? "ok" : "ko"}"/><text x="${f(b.x + b.w + 6)}" y="${f(cy + 5)}" font-size="16" font-weight="700" fill="${col}">${ctx.verdict[s.id] ? "✓" : "✗"}</text>`;
  }
  const tip = s.tip ? `<title>${escapeXml(s.tip)}</title>` : "";
  return `<g${attrs}>${inner}${tip}</g>`;
}
function answerMarkers(scene: DrawingScene): string {
  return scene.shapes.filter((s) => s.answer).map((s) => {
    const a = s.answer!;
    const name = s.kind === "text" ? s.text.replace(/\n/g, " ") : s.kind === "pin" ? s.label || s.id : s.id;
    return `<g class="dw-answer" pointer-events="none"><circle cx="${f(a.x)}" cy="${f(a.y)}" r="${f(a.tol ?? 30)}" fill="#f59e0b" fill-opacity=".12" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/><path d="M${f(a.x - 5)} ${f(a.y)}h10M${f(a.x)} ${f(a.y - 5)}v10" stroke="#b45309" stroke-width="1.5" vector-effect="non-scaling-stroke"/><title>${escapeXml(`Position attendue : ${name}`)}</title></g>`;
  }).join("");
}

/** Mise en forme d'un tracé à main levée de l'aperçu (pas de point isolé invisible : un seul point devient un petit disque). */
function strokeSvg(s: PolyShape): string {
  const pts = s.points.length === 1 ? [s.points[0], [s.points[0][0] + 0.01, s.points[0][1]] as [number, number]] : s.points;
  return `<polyline data-stroke="${escapeXml(s.id)}" points="${pointsAttr(pts)}" fill="none" stroke="${s.stroke}" stroke-width="${f(s.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// ───────────────────────── Scène complète ─────────────────────────
export function drawingToSvg(scene: DrawingScene, opts: DrawingRenderOptions = {}): string {
  const { width: w, height: h } = scene;
  const idp = safeId(opts.id);
  const stretch = scene.fit === "stretch";
  const label = (opts.label || scene.alt || describeDrawing(scene)).replace(/\s+/g, " ").trim();
  const interactive = opts.interactive === true;
  const wantsTouch = interactive && (scene.interaction.freehand || scene.shapes.some((s) => s.draggable));
  const verdict = opts.runtime?.checked ? checkPlacements(scene, opts.runtime).results : undefined;
  const k: [number, number] = stretch && opts.pixelSize ? [Math.max(1e-6, opts.pixelSize.width) / w, Math.max(1e-6, opts.pixelSize.height) / h] : [1, 1];
  const ctx: ShapeContext = { stretch, k, interactive, runtime: opts.runtime, verdict, showAnswers: opts.showAnswers === true };
  const style = `display:block;${wantsTouch ? "touch-action:none;" : ""}${interactive && scene.interaction.freehand ? "cursor:crosshair;" : ""}user-select:none`;
  const root = opts.standalone
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="${stretch ? "none" : "xMidYMid meet"}" font-family="${FONT}" role="img" aria-label="${escapeXml(label)}">`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="${stretch ? "none" : "xMidYMid meet"}" font-family="${FONT}" role="img" aria-label="${escapeXml(label)}" data-drawing-svg="${escapeXml(opts.id || "")}" style="${style}">`;
  let out = `${root}<title>${escapeXml(label)}</title>`;
  if (scene.background !== "transparent") out += `<rect class="dw-bg" x="0" y="0" width="${w}" height="${h}" fill="${scene.background}"/>`;
  if (scene.image) {
    const par = scene.imageFit === "fill" ? "none" : scene.imageFit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
    out += `<image class="dw-image" href="${scene.image}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="${par}"${scene.imageOpacity !== undefined ? ` opacity="${f(scene.imageOpacity)}"` : ""}/>`;
  }
  out += gridSvg(scene.grid, w, h);
  if (scene.plot) out += plotSvg(scene.plot, w, h, idp);
  out += scene.shapes.map((s) => shapeSvg(s, ctx)).join("");
  if (opts.showAnswers) out += answerMarkers(scene);
  if (opts.runtime?.strokes.length) out += opts.runtime.strokes.map(strokeSvg).join("");
  return `${out}</svg>`;
}

// ───────────────────────── Barre d'outils de l'aperçu ─────────────────────────
export interface DrawingToolbarLabels { pen: string; eraser: string; undo: string; clear: string; check: string; reset: string; width: string; score: (ok: number, total: number) => string }
export const DEFAULT_TOOLBAR_LABELS: DrawingToolbarLabels = {
  pen: "Crayon", eraser: "Gomme", undo: "Annuler", clear: "Effacer", check: "Vérifier", reset: "Recommencer", width: "Épaisseur",
  score: (ok, total) => `${ok} / ${total} bien placé${ok > 1 ? "s" : ""}`,
};
export function drawingToolbarHtml(scene: DrawingScene, runtime: DrawingRuntime | undefined, labels: DrawingToolbarLabels = DEFAULT_TOOLBAR_LABELS): string {
  const freehand = scene.interaction.freehand;
  const canCheck = scene.interaction.check && scene.shapes.some((s) => s.answer);
  if (!freehand && !canCheck) return "";
  const rt = runtime ?? { strokes: [], offsets: {}, checked: false, tool: "pen" as const, penColor: scene.interaction.penColor, penWidth: scene.interaction.penWidth };
  const btn = (act: string, value: string, text: string, pressed?: boolean, extra = "") =>
    `<button type="button" class="dw-btn" data-drawing-act="${act}" data-value="${escapeXml(value)}"${pressed === undefined ? "" : ` aria-pressed="${pressed}"`}${extra}>${escapeXml(text)}</button>`;
  let html = `<div class="dw-bar" role="toolbar" aria-label="Outils du dessin">`;
  if (freehand) {
    html += scene.interaction.palette.map((c) => `<button type="button" class="dw-sw" data-drawing-act="color" data-value="${c}" aria-label="Couleur ${c}" aria-pressed="${rt.tool === "pen" && rt.penColor === c}" style="background:${c}"></button>`).join("");
    html += [2, 4, 8].map((wd) => btn("width", String(wd), wd === 2 ? "S" : wd === 4 ? "M" : "L", rt.penWidth === wd, ` title="${escapeXml(labels.width)} ${wd}"`)).join("");
    html += btn("tool", "eraser", labels.eraser, rt.tool === "eraser") + btn("undo", "", labels.undo) + btn("clear", "", labels.clear);
  }
  if (canCheck) {
    html += btn("check", "", labels.check) + btn("reset", "", labels.reset);
    if (rt.checked) { const r = checkPlacements(scene, rt); html += `<span class="dw-score" role="status">${escapeXml(labels.score(r.correct, r.total))}</span>`; }
  }
  return `${html}</div>`;
}

/** Contenu intérieur d'un composant « drawing » : surface SVG + barre d'outils (aperçu seulement). */
export function drawingBodyHtml(scene: DrawingScene, opts: DrawingRenderOptions = {}): string {
  return `<div class="dw-surface">${drawingToSvg(scene, opts)}</div>${opts.interactive ? drawingToolbarHtml(scene, opts.runtime) : ""}`;
}

