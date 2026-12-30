// Interactivité de l'aperçu des composants de dessin : tracé à main levée, gomme, glisser-déposer des étiquettes,
// bouton « Vérifier ». L'état est gardé ici (par composant) et jamais écrit dans le projet : il disparaît en quittant l'aperçu.
import { hitTestShape, newDrawingRuntime, round2, simplifyPath, type DrawingRuntime, type DrawingScene, type Point, type PolyShape } from "./model/drawing.ts";
import { drawingBodyHtml } from "./model/drawing-render.ts";

const runtimes = new Map<string, DrawingRuntime>();
const MAX_STROKES = 400;
let strokeCounter = 0;

export function getDrawingRuntime(id: string): DrawingRuntime | undefined { return runtimes.get(id); }
export function resetDrawingRuntimes(): void { runtimes.clear(); }

export interface DrawingPreviewHost {
  isPreview(): boolean;
  getScene(widgetId: string): DrawingScene | undefined;
  /** Taille réelle du composant (px) : garde les pointes de flèche non déformées pour les formes étirées. */
  sizeOf(widgetId: string): { width: number; height: number } | undefined;
}

function ensureRuntime(id: string, scene: DrawingScene): DrawingRuntime {
  let rt = runtimes.get(id);
  if (!rt) { rt = newDrawingRuntime(scene); runtimes.set(id, rt); }
  return rt;
}

function toScene(svg: SVGSVGElement, e: { clientX: number; clientY: number }): Point {
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [round2(p.x), round2(p.y)];
}

type Op =
  | { kind: "stroke"; id: string; svg: SVGSVGElement; pts: Point[]; el: SVGPolylineElement; rt: DrawingRuntime }
  | { kind: "drag"; id: string; shapeId: string; start: Point; base: { x: number; y: number }; g: SVGGElement; svg: SVGSVGElement; rt: DrawingRuntime }
  | { kind: "erase"; id: string; svg: SVGSVGElement; rt: DrawingRuntime };

/** Branche une seule fois les écouteurs sur le canevas du Studio (délégation : les rendus successifs remplacent le DOM). */
export function bindDrawingPreview(root: HTMLElement, host: DrawingPreviewHost): void {
  let op: Op | null = null;

  const refresh = (id: string) => {
    const scene = host.getScene(id), el = root.querySelector<HTMLElement>(`[data-drawing-host="${CSS.escape(id)}"]`);
    if (!scene || !el) return;
    el.innerHTML = drawingBodyHtml(scene, { id, interactive: true, runtime: runtimes.get(id), pixelSize: host.sizeOf(id) });
  };

  const eraseAt = (o: Extract<Op, { kind: "erase" }>, pt: Point) => {
    const gone = o.rt.strokes.filter((s) => hitTestShape(s, pt[0], pt[1], 8));
    if (!gone.length) return;
    o.rt.strokes = o.rt.strokes.filter((s) => !gone.includes(s));
    for (const s of gone) o.svg.querySelector(`[data-stroke="${CSS.escape(s.id)}"]`)?.remove();
  };

  root.addEventListener("pointerdown", (e) => {
    if (!host.isPreview() || e.button !== 0) return;
    const target = e.target as Element;
    const svg = target.closest?.("svg[data-drawing-svg]") as SVGSVGElement | null;
    if (!svg) return;
    const id = svg.dataset.drawingSvg || "", scene = host.getScene(id);
    if (!scene) return;
    const rt = ensureRuntime(id, scene), pt = toScene(svg, e);
    const dragEl = target.closest<SVGGElement>("[data-draggable]");
    if (dragEl && dragEl.dataset.shape) {
      const shapeId = dragEl.dataset.shape;
      op = { kind: "drag", id, shapeId, start: pt, base: { ...(rt.offsets[shapeId] ?? { x: 0, y: 0 }) }, g: dragEl, svg, rt };
      dragEl.style.cursor = "grabbing";
      svg.setPointerCapture(e.pointerId); e.preventDefault();
      return;
    }
    if (!scene.interaction.freehand) return;
    svg.setPointerCapture(e.pointerId); e.preventDefault();
    if (rt.tool === "eraser") { op = { kind: "erase", id, svg, rt }; eraseAt(op, pt); return; }
    const el = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    el.setAttribute("points", `${pt[0]},${pt[1]} ${pt[0] + 0.01},${pt[1]}`);
    for (const [k, v] of Object.entries({ fill: "none", stroke: rt.penColor, "stroke-width": String(rt.penWidth), "stroke-linecap": "round", "stroke-linejoin": "round" })) el.setAttribute(k, v);
    svg.appendChild(el);
    op = { kind: "stroke", id, svg, pts: [pt], el, rt };
  });

  root.addEventListener("pointermove", (e) => {
    if (!op) return;
    const pt = toScene(op.svg, e);
    if (op.kind === "stroke") {
      const last = op.pts[op.pts.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 1.2 || op.pts.length > 3000) return;
      op.pts.push(pt);
      op.el.setAttribute("points", op.pts.map(([x, y]) => `${x},${y}`).join(" "));
    } else if (op.kind === "drag") {
      const off = { x: round2(op.base.x + pt[0] - op.start[0]), y: round2(op.base.y + pt[1] - op.start[1]) };
      op.rt.offsets[op.shapeId] = off;
      op.g.setAttribute("transform", `translate(${off.x} ${off.y})`);
    } else eraseAt(op, pt);
  });

  const finish = () => {
    const current = op; op = null;
    if (!current) return;
    if (current.kind === "drag") { current.g.style.cursor = "grab"; if (current.rt.checked) { current.rt.checked = false; refresh(current.id); } return; }
    if (current.kind !== "stroke") return;
    if (current.rt.strokes.length >= MAX_STROKES) { current.el.remove(); return; }
    const stroke: PolyShape = {
      id: `k${++strokeCounter}`, kind: "path", points: simplifyPath(current.pts), stroke: current.rt.penColor, fill: "none", strokeWidth: current.rt.penWidth,
    };
    if (stroke.points.length < 2) stroke.points = [current.pts[0], [current.pts[0][0] + 0.01, current.pts[0][1]]];
    current.rt.strokes.push(stroke);
    current.el.setAttribute("data-stroke", stroke.id);
  };
  root.addEventListener("pointerup", finish);
  root.addEventListener("pointercancel", finish);

  root.addEventListener("click", (e) => {
    if (!host.isPreview()) return;
    const btn = (e.target as Element).closest<HTMLElement>("[data-drawing-act]");
    const hostEl = btn?.closest<HTMLElement>("[data-drawing-host]");
    if (!btn || !hostEl) return;
    const id = hostEl.dataset.drawingHost || "", scene = host.getScene(id);
    if (!scene) return;
    const rt = ensureRuntime(id, scene), value = btn.dataset.value || "";
    switch (btn.dataset.drawingAct) {
      case "color": rt.penColor = value; rt.tool = "pen"; break;
      case "width": { const n = Number(value); if (Number.isFinite(n)) rt.penWidth = n; rt.tool = "pen"; break; }
      case "tool": rt.tool = rt.tool === "eraser" ? "pen" : "eraser"; break;
      case "undo": rt.strokes.pop(); break;
      case "clear": rt.strokes = []; break;
      case "check": rt.checked = true; break;
      case "reset": rt.offsets = {}; rt.checked = false; break;
      default: return;
    }
    e.stopPropagation();
    refresh(id);
  });
}
