// Éditeur de dessin : fenêtre modale pour créer et modifier une scène (model/drawing.ts).
// Autonome : ne dépend ni de main.ts ni du projet. Reçoit une scène, renvoie la scène modifiée (assainie) ou null si on abandonne.
// Pas de window.prompt/confirm : la saisie de texte et la confirmation d'abandon sont intégrées à la fenêtre.
import {
  clampNumber, compileExpression, DEFAULT_PALETTE, DRAWING_LIMITS, geoToScene, hitTestShape, isValidGeo, nextShapeId, round2,
  sanitizeDrawingScene, sanitizeShape, scaleShape, sceneToGeo, shapeAnchor, shapeBounds, simplifyPath, snapValue, translateShape,
  type DrawingScene, type DrawShape, type PlotSettings, type Point, type Rect,
} from "./model/drawing.ts";
import { drawingToSvg, escapeXml } from "./model/drawing-render.ts";
import { presetScene } from "./model/drawing-presets.ts";
import { rbIcon } from "./ribbon-icons.ts";

export interface DrawingEditorOptions {
  title?: string;
  /** Lit une image choisie (réduction éventuelle) et renvoie une data URI raster ; sinon lecture directe limitée à 2 Mo. */
  readImage?: (file: File) => Promise<string>;
}

type Tool = "select" | "pen" | "line" | "arrow" | "rect" | "ellipse" | "polygon" | "polyline" | "text" | "pin";
const TOOLS: Array<{ id: Tool; icon: string; label: string; key: string; hint: string }> = [
  { id: "select", icon: "cursorSelect", label: "Sélection", key: "V", hint: "Cliquez une forme pour la sélectionner, glissez pour la déplacer, tirez une poignée pour la redimensionner." },
  { id: "pen", icon: "pencil", label: "Crayon", key: "P", hint: "Maintenez et dessinez à main levée." },
  { id: "line", icon: "line", label: "Ligne", key: "L", hint: "Glissez pour tracer une ligne." },
  { id: "arrow", icon: "arrow", label: "Flèche", key: "A", hint: "Glissez pour tracer une flèche." },
  { id: "rect", icon: "rect", label: "Rectangle", key: "R", hint: "Glissez (ou cliquez) pour créer un rectangle." },
  { id: "ellipse", icon: "ellipse", label: "Ellipse", key: "E", hint: "Glissez (ou cliquez) pour créer une ellipse." },
  { id: "polygon", icon: "polygon", label: "Polygone", key: "G", hint: "Cliquez chaque sommet ; double-clic ou Entrée pour fermer ; Échap pour annuler." },
  { id: "polyline", icon: "polyline", label: "Ligne brisée", key: "B", hint: "Cliquez chaque point ; double-clic ou Entrée pour terminer ; Échap pour annuler." },
  { id: "text", icon: "tText", label: "Texte", key: "T", hint: "Cliquez où placer le texte, saisissez-le puis Entrée." },
  { id: "pin", icon: "pin", label: "Repère", key: "M", hint: "Cliquez pour poser une épingle (carte, point d'intérêt)." },
];
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const MAX_UNDO = 100;
type Tab = "element" | "dessin" | "repere";

interface NewStyle { stroke: string; fill: string; strokeWidth: number; dash: "" | "dashed" | "dotted"; opacity: number }

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function loadImageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error("Image illisible."));
    img.src = src;
  });
}
function defaultReadImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|gif|webp|bmp)$/.test(file.type)) { reject(new Error("Format non pris en charge (PNG, JPEG, GIF, WebP ou BMP).")); return; }
    if (file.size > 2_000_000) { reject(new Error("Image trop volumineuse (2 Mo maximum).")); return; }
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Lecture de l'image impossible."));
    r.readAsDataURL(file);
  });
}

export function openDrawingEditor(initial: DrawingScene, opts: DrawingEditorOptions = {}): Promise<DrawingScene | null> {
  return new Promise((resolve) => {
    let scene = sanitizeDrawingScene(clone(initial));
    let selection: string | null = null;
    let tool: Tool = "select";
    let zoom = 1;
    let tab: Tab = "element";
    let draft: DrawShape | null = null;
    let polyPoints: Point[] = [];
    let polyHover: Point | null = null;
    let textInput: HTMLInputElement | null = null;
    let editOpen = false, discardArmed = false, discardTimer = 0;
    const undoStack: DrawingScene[] = [], redoStack: DrawingScene[] = [];
    const style: NewStyle = { stroke: "#2563eb", fill: "#dbeafe", strokeWidth: 3, dash: "", opacity: 1 };
    const readImage = opts.readImage ?? defaultReadImage;

    const dialog = document.createElement("dialog");
    dialog.className = "drawing-editor";
    dialog.setAttribute("aria-label", opts.title || "Éditeur de dessin");
    dialog.innerHTML = `
      <div class="de-head"><strong>${escapeXml(opts.title || "Éditeur de dessin")}</strong><span class="de-status" role="status" aria-live="polite"></span>
        <span class="de-head-actions"><button type="button" data-de="undo" title="Annuler (Ctrl+Z)" aria-label="Annuler">${rbIcon("undo")}</button><button type="button" data-de="redo" title="Rétablir (Ctrl+Y)" aria-label="Rétablir">${rbIcon("redo")}</button>
        <button type="button" data-de="cancel">Annuler les modifications</button><button type="button" class="primary" data-de="apply">Appliquer</button></span></div>
      <div class="de-body"><div class="de-tools" role="toolbar" aria-label="Outils de dessin" aria-orientation="vertical">
        ${TOOLS.map((t) => `<button type="button" class="de-tool" data-tool="${t.id}" title="${escapeXml(`${t.label} (${t.key})`)}" aria-label="${escapeXml(t.label)}" aria-pressed="false">${rbIcon(t.icon)}</button>`).join("")}
        <span class="de-sep"></span>
        <button type="button" class="de-tool" data-de="zoom-out" title="Zoom arrière" aria-label="Zoom arrière">${rbIcon("zoomOut")}</button><button type="button" class="de-tool" data-de="zoom-in" title="Zoom avant" aria-label="Zoom avant">${rbIcon("zoomIn")}</button><button type="button" class="de-tool" data-de="zoom-fit" title="Ajuster à la fenêtre" aria-label="Ajuster à la fenêtre">${rbIcon("expand")}</button></div>
        <div class="de-stage"><div class="de-canvas"></div></div>
        <div class="de-side"><div class="de-tabs" role="tablist">
          <button type="button" role="tab" data-tab="element">Élément</button><button type="button" role="tab" data-tab="dessin">Dessin</button><button type="button" role="tab" data-tab="repere">Repère</button></div>
          <div class="de-panel"></div></div></div>
      <div class="de-foot"><span class="de-hint"></span><span class="de-coords"></span></div>`;
    document.body.append(dialog);

    const $ = <T extends HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
    const stage = $("div.de-stage"), canvasBox = $("div.de-canvas"), panel = $("div.de-panel");
    const statusEl = $("span.de-status"), hintEl = $("span.de-hint"), coordsEl = $("span.de-coords");

    const say = (msg: string) => { statusEl.textContent = msg; };
    const selShape = (): DrawShape | undefined => scene.shapes.find((s) => s.id === selection);
    const gridStep = () => (scene.grid.snap && scene.grid.kind !== "none" ? scene.grid.size : 0);
    const snapPt = (p: Point): Point => [round2(snapValue(p[0], gridStep())), round2(snapValue(p[1], gridStep()))];
    const baseStyle = () => ({ stroke: style.stroke, fill: style.fill, strokeWidth: style.strokeWidth, ...(style.dash ? { dash: style.dash } : {}), ...(style.opacity < 1 ? { opacity: style.opacity } : {}) });

    function pushUndo() {
      undoStack.push(clone(scene));
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      redoStack.length = 0;
      syncButtons();
    }
    function restore(s: DrawingScene) {
      scene = s;
      if (selection && !selShape()) selection = null;
      cancelDraft(); renderAll();
    }
    function undo() { const s = undoStack.pop(); if (!s) return; redoStack.push(clone(scene)); restore(s); say("Annulé."); }
    function redo() { const s = redoStack.pop(); if (!s) return; undoStack.push(clone(scene)); restore(s); say("Rétabli."); }
    function syncButtons() {
      $<HTMLButtonElement>('[data-de="undo"]').disabled = undoStack.length === 0;
      $<HTMLButtonElement>('[data-de="redo"]').disabled = redoStack.length === 0;
      dialog.querySelectorAll<HTMLElement>("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tool === tool)));
      dialog.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
      hintEl.textContent = TOOLS.find((t) => t.id === tool)?.hint ?? "";
    }

    // ───────────── Surface ─────────────
    function overlay(): string {
      const s = selShape();
      if (!s || tool !== "select") return "";
      const b = shapeBounds(s), hs = 9 / zoom, pad = 2 / zoom;
      const x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2;
      const pos: Record<string, Point> = { nw: [x, y], n: [x + w / 2, y], ne: [x + w, y], e: [x + w, y + h / 2], se: [x + w, y + h], s: [x + w / 2, y + h], sw: [x, y + h], w: [x, y + h / 2] };
      const handles = s.kind === "pin" ? "" : HANDLES.map((k) => `<rect data-handle="${k}" x="${round2(pos[k][0] - hs / 2)}" y="${round2(pos[k][1] - hs / 2)}" width="${round2(hs)}" height="${round2(hs)}" fill="#ffffff" stroke="#2563eb" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${k}-resize"/>`).join("");
      return `<g class="de-overlay"><rect x="${round2(x)}" y="${round2(y)}" width="${round2(w)}" height="${round2(h)}" fill="none" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" pointer-events="none"/>${handles}</g>`;
    }
    function renderSurface() {
      let shown = scene;
      const extra: DrawShape[] = [];
      if (draft) extra.push(draft);
      if (polyPoints.length) {
        const pts = polyHover ? [...polyPoints, polyHover] : polyPoints;
        if (pts.length >= 2) extra.push({ ...(baseStyle() as object), id: "draft", kind: "polyline", points: pts, fill: "none" } as DrawShape);
      }
      if (extra.length) shown = { ...scene, shapes: [...scene.shapes, ...extra] };
      canvasBox.style.width = `${Math.round(scene.width * zoom)}px`;
      canvasBox.style.height = `${Math.round(scene.height * zoom)}px`;
      canvasBox.classList.toggle("de-transparent", scene.background === "transparent");
      const svg = drawingToSvg(shown, { id: "editor", showAnswers: true, label: "Zone d'édition du dessin", pixelSize: { width: scene.width * zoom, height: scene.height * zoom } });
      const marked = svg.replace(/<svg /, '<svg data-editor-svg="1" ').replace(/<\/svg>$/, `${overlay()}</svg>`);
      const keep = textInput;
      canvasBox.innerHTML = marked;
      if (keep) canvasBox.append(keep);
    }
    const svgEl = () => canvasBox.querySelector<SVGSVGElement>("svg[data-editor-svg]");
    function toScene(e: { clientX: number; clientY: number }): Point {
      const svg = svgEl(), m = svg?.getScreenCTM();
      if (!svg || !m) return [0, 0];
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return [round2(p.x), round2(p.y)];
    }
    function setZoom(z: number) { zoom = Math.min(4, Math.max(0.2, round2(z))); renderSurface(); say(`Zoom ${Math.round(zoom * 100)} %`); }
    function fit() { zoom = Math.min(3, Math.max(0.2, Math.min((stage.clientWidth - 28) / scene.width, (stage.clientHeight - 28) / scene.height))); renderSurface(); }

    // ───────────── Création et modification ─────────────
    /** Ajoute une forme et la sélectionne ; l'outil repasse en « Sélection » (sauf le crayon, qu'on enchaîne) pour que les poignées s'affichent aussitôt. */
    function addShape(raw: Record<string, unknown>, keepTool = false) {
      const taken = new Set(scene.shapes.map((s) => s.id));
      const shape = sanitizeShape({ ...raw, id: nextShapeId(scene.shapes) }, taken);
      if (!shape) { say("Forme trop petite ou invalide."); return; }
      if (scene.shapes.length >= DRAWING_LIMITS.maxShapes) { say(`Limite de ${DRAWING_LIMITS.maxShapes} éléments atteinte.`); return; }
      pushUndo();
      scene.shapes.push(shape);
      selection = shape.id;
      if (!keepTool) tool = "select";
      renderAll();
    }
    function setShape(id: string, patch: Record<string, unknown>) {
      const i = scene.shapes.findIndex((s) => s.id === id);
      if (i < 0) return;
      const taken = new Set(scene.shapes.filter((s) => s.id !== id).map((s) => s.id));
      const clean = sanitizeShape({ ...scene.shapes[i], ...patch }, taken);
      if (clean) scene.shapes[i] = clean;
    }
    function removeSelected() {
      if (!selection) return;
      pushUndo();
      scene.shapes = scene.shapes.filter((s) => s.id !== selection);
      selection = null;
      renderAll(); say("Élément supprimé.");
    }
    function duplicateSelected() {
      const s = selShape();
      if (!s) return;
      const copy = translateShape({ ...clone(s), id: nextShapeId(scene.shapes) }, 14, 14) as DrawShape & { answer?: unknown };
      delete copy.answer;
      pushUndo();
      scene.shapes.push(copy);
      selection = copy.id;
      renderAll(); say("Élément dupliqué.");
    }
    function reorder(where: "front" | "back" | "up" | "down") {
      const i = scene.shapes.findIndex((s) => s.id === selection);
      if (i < 0) return;
      const j = where === "front" ? scene.shapes.length - 1 : where === "back" ? 0 : where === "up" ? Math.min(scene.shapes.length - 1, i + 1) : Math.max(0, i - 1);
      if (j === i) return;
      pushUndo();
      const [item] = scene.shapes.splice(i, 1);
      scene.shapes.splice(j, 0, item);
      renderSurface(); say("Ordre modifié.");
    }
    function nudge(dx: number, dy: number) {
      const s = selShape();
      if (!s) return;
      pushUndo();
      scene.shapes[scene.shapes.indexOf(s)] = translateShape(s, dx, dy);
      renderSurface();
    }

    function cancelDraft() {
      draft = null; polyPoints = []; polyHover = null;
      if (textInput) { textInput.remove(); textInput = null; }
      renderSurface();
    }
    function finishPoly(close: boolean) {
      const min = close ? 3 : 2;
      const pts = polyPoints.slice();
      if (pts.length > 1) { const a = pts[pts.length - 1], b = pts[pts.length - 2]; if (a[0] === b[0] && a[1] === b[1]) pts.pop(); }
      polyPoints = []; polyHover = null;
      if (pts.length < min) { renderSurface(); say(`Il faut au moins ${min} points.`); return; }
      addShape({ ...baseStyle(), kind: close ? "polygon" : "polyline", points: pts, fill: close ? style.fill : "none" });
    }
    function askText(pt: Point) {
      if (textInput) textInput.remove();
      const input = document.createElement("input");
      input.type = "text"; input.className = "de-text-input"; input.maxLength = 120; input.placeholder = "Texte…"; input.setAttribute("aria-label", "Texte à placer");
      input.style.left = `${pt[0] * zoom}px`; input.style.top = `${pt[1] * zoom - 14}px`;
      let done = false;
      const commit = (ok: boolean) => {
        if (done) return; done = true;
        const value = input.value.trim();
        input.remove(); textInput = null;
        if (ok && value) { addShape({ kind: "text", x: pt[0], y: pt[1], text: value, size: 20, fill: style.stroke === "none" ? "#111827" : style.stroke, stroke: "none", anchor: "start" }); }
        else renderSurface();
      };
      input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); commit(true); } else if (ev.key === "Escape") { ev.preventDefault(); commit(false); } });
      input.addEventListener("blur", () => commit(true));
      textInput = input; canvasBox.append(input);
      input.focus();
    }

    // ───────────── Pointeur ─────────────
    type Op =
      | { kind: "create"; start: Point }
      | { kind: "pen"; pts: Point[] }
      | { kind: "move"; start: Point; orig: DrawShape; id: string; moved: boolean }
      | { kind: "resize"; start: Point; orig: DrawShape; origBounds: Rect; handle: string; id: string; moved: boolean };
    let op: Op | null = null;
    // Texte : le champ de saisie n'est créé qu'au RELÂCHEMENT de la souris. Créé à l'appui, le focus par défaut du mousedown le lui volait par intermittence
    // et la frappe partait dans les raccourcis clavier.
    let pendingText: Point | null = null;
    // Le SVG est remplacé à chaque rendu : l'évènement « dblclick » du navigateur n'est donc pas fiable ; le double-clic est détecté ici.
    let lastDown = { t: 0, x: -999, y: -999 };

    function draftFrom(t: Tool, a: Point, b: Point): DrawShape | null {
      const common = { ...baseStyle(), id: "draft" };
      const raw: Record<string, unknown> =
        t === "rect" || t === "ellipse" ? { ...common, kind: t, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) }
        : t === "line" || t === "arrow" ? { ...common, kind: t, x1: a[0], y1: a[1], x2: b[0], y2: b[1], fill: "none" }
        : {};
      return sanitizeShape(raw, new Set());
    }
    function hit(pt: Point): DrawShape | undefined {
      for (let i = scene.shapes.length - 1; i >= 0; i--) if (hitTestShape(scene.shapes[i], pt[0], pt[1], 6 / zoom)) return scene.shapes[i];
      return undefined;
    }

    canvasBox.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(".de-text-input")) return;
      const raw = toScene(e), pt = tool === "select" ? raw : snapPt(raw);
      canvasBox.setPointerCapture(e.pointerId);
      if (tool === "select") {
        const handle = (e.target as Element).closest?.("[data-handle]")?.getAttribute("data-handle");
        const sel = selShape();
        if (handle && sel) { op = { kind: "resize", start: raw, orig: sel, origBounds: shapeBounds(sel), handle, id: sel.id, moved: false }; return; }
        const h = hit(raw);
        selection = h?.id ?? null;
        if (h) op = { kind: "move", start: raw, orig: h, id: h.id, moved: false };
        renderSurface(); renderPanel();
        return;
      }
      if (tool === "pen") { op = { kind: "pen", pts: [pt] }; return; }
      if (tool === "polygon" || tool === "polyline") {
        const now = e.timeStamp, quick = now - lastDown.t < 400 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 8;
        lastDown = { t: now, x: e.clientX, y: e.clientY };
        if (quick && polyPoints.length) { finishPoly(tool === "polygon"); return; } // second appui du double-clic : le point est déjà posé par le premier
        polyPoints.push(pt); polyHover = pt; renderSurface();
        return;
      }
      if (tool === "text") { pendingText = pt; return; }
      if (tool === "pin") {
        const n = scene.shapes.filter((s) => s.kind === "pin").length + 1;
        addShape({ kind: "pin", x: pt[0], y: pt[1], label: `Repère ${n}`, fill: style.stroke === "none" ? "#dc2626" : style.stroke });
        return;
      }
      op = { kind: "create", start: pt };
      draft = draftFrom(tool, pt, pt);
    });
    canvasBox.addEventListener("pointermove", (e) => {
      const raw = toScene(e);
      coordsEl.textContent = `x ${Math.round(raw[0])} · y ${Math.round(raw[1])}${scene.geo ? ` · ${(() => { const g = sceneToGeo(scene.geo, scene, raw[0], raw[1]); return `${g.lat.toFixed(4)}°, ${g.lon.toFixed(4)}°`; })()}` : ""}`;
      if ((tool === "polygon" || tool === "polyline") && polyPoints.length) { polyHover = snapPt(raw); renderSurface(); }
      if (!op) return;
      if (op.kind === "create") { draft = draftFrom(tool, op.start, snapPt(raw)); renderSurface(); }
      else if (op.kind === "pen") {
        const last = op.pts[op.pts.length - 1];
        if (Math.hypot(raw[0] - last[0], raw[1] - last[1]) < 1.5 || op.pts.length > 3000) return;
        op.pts.push(raw);
        draft = sanitizeShape({ ...baseStyle(), id: "draft", kind: "path", points: op.pts.slice(0, DRAWING_LIMITS.maxPoints), fill: "none" }, new Set());
        renderSurface();
      } else if (op.kind === "move") {
        const step = gridStep();
        let dx = raw[0] - op.start[0], dy = raw[1] - op.start[1];
        if (!op.moved && Math.hypot(dx, dy) < 3 / zoom) return;
        if (!op.moved) { pushUndo(); op.moved = true; }
        if (step) { dx = Math.round(dx / step) * step; dy = Math.round(dy / step) * step; }
        const moving = op, i = scene.shapes.findIndex((s) => s.id === moving.id);
        if (i >= 0) scene.shapes[i] = translateShape(moving.orig, dx, dy);
        renderSurface();
      } else if (op.kind === "resize") {
        if (!op.moved) { pushUndo(); op.moved = true; }
        const p = e.shiftKey ? raw : snapPt(raw), b = op.origBounds, h = op.handle;
        let x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
        if (h.includes("w")) x1 = Math.min(p[0], x2 - 4); if (h.includes("e")) x2 = Math.max(p[0], x1 + 4);
        if (h.includes("n")) y1 = Math.min(p[1], y2 - 4); if (h.includes("s")) y2 = Math.max(p[1], y1 + 4);
        const resizing = op, i = scene.shapes.findIndex((s) => s.id === resizing.id);
        if (i >= 0) scene.shapes[i] = scaleShape(resizing.orig, b, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
        renderSurface();
      }
    });
    const endOp = () => {
      if (pendingText) { const at = pendingText; pendingText = null; askText(at); return; }
      const o = op; op = null;
      if (!o) return;
      if (o.kind === "create" && draft) {
        const d = draft; draft = null;
        const tiny = (d.kind === "rect" || d.kind === "ellipse") ? d.w < 3 && d.h < 3 : (d.kind === "line" || d.kind === "arrow") ? Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < 3 : false;
        if (tiny) {
          if (d.kind === "rect" || d.kind === "ellipse") addShape({ ...baseStyle(), kind: d.kind, x: o.start[0] - 50, y: o.start[1] - 35, w: 100, h: 70 });
          else { renderSurface(); say("Tracé trop court."); return; }
        } else addShape({ ...d });
      } else if (o.kind === "pen") {
        draft = null;
        const pts = simplifyPath(o.pts);
        if (pts.length >= 2) addShape({ ...baseStyle(), kind: "path", points: pts, fill: "none" }, true);
        else renderSurface();
      } else { renderSurface(); renderPanel(); }
    };
    canvasBox.addEventListener("pointerup", endOp);
    canvasBox.addEventListener("pointercancel", endOp);
    canvasBox.addEventListener("dblclick", () => { if ((tool === "polygon" || tool === "polyline") && polyPoints.length) finishPoly(tool === "polygon"); });

    // ───────────── Panneaux ─────────────
    const row = (label: string, control: string, cls = "") => `<label class="de-row ${cls}"><span>${escapeXml(label)}</span>${control}</label>`;
    const numIn = (k: string, v: number, min: number, max: number, step: number | "any" = 1, extra = "") => `<input type="number" data-k="${k}" value="${round2(v)}" min="${min}" max="${max}" step="${step}"${extra}>`;
    const colorIn = (k: string, v: string, extra = "") => `<input type="color" data-k="${k}" value="${/^#[0-9a-f]{6}$/.test(v) ? v : "#000000"}"${extra}>`;
    const check = (k: string, on: boolean, label: string, extra = "") => `<label class="de-check"><input type="checkbox" data-k="${k}"${on ? " checked" : ""}${extra}> ${escapeXml(label)}</label>`;
    const sel = (k: string, v: string, options: Array<[string, string]>) => `<select data-k="${k}">${options.map(([o, l]) => `<option value="${o}"${o === v ? " selected" : ""}>${escapeXml(l)}</option>`).join("")}</select>`;
    const btn = (act: string, label: string, extra = "", icon = "") => `<button type="button" data-act="${act}"${extra}>${icon ? rbIcon(icon) : ""}${escapeXml(label)}</button>`;
    const section = (title: string, body: string) => `<div class="de-section"><div class="de-section-title">${escapeXml(title)}</div>${body}</div>`;

    function styleControls(v: { stroke: string; fill: string; strokeWidth: number; dash: string; opacity: number }, kind: string): string {
      const isText = kind === "text";
      let h = "";
      if (isText) h += `<div class="de-pair">${row("Couleur du texte", colorIn("fill", v.fill))}</div>`;
      else {
        const lineLike = kind === "line" || kind === "arrow" || kind === "polyline" || kind === "path";
        h += `<div class="de-pair">${row(kind === "pin" ? "Contour" : "Trait", colorIn("stroke", v.stroke === "none" ? "#000000" : v.stroke, v.stroke === "none" ? " disabled" : ""))}${kind === "pin" ? "" : check("strokeNone", v.stroke === "none", "Aucun")}</div>`;
        if (!lineLike) h += `<div class="de-pair">${row(kind === "pin" ? "Couleur" : "Remplissage", colorIn("fill", v.fill === "none" ? "#ffffff" : v.fill, v.fill === "none" ? " disabled" : ""))}${kind === "pin" ? "" : check("fillNone", v.fill === "none", "Aucun")}</div>`;
        if (kind !== "pin") h += row("Épaisseur", numIn("strokeWidth", v.strokeWidth, 0, 40, 0.5)) + row("Style du trait", sel("dash", v.dash, [["", "Plein"], ["dashed", "Tirets"], ["dotted", "Pointillés"]]));
      }
      return h + row("Opacité (%)", numIn("opacity", Math.round(v.opacity * 100), 5, 100, 5));
    }
    function elementPanel(): string {
      const s = selShape();
      if (!s) {
        return section("Nouvelles formes", `<p class="de-note">Ces réglages s'appliquent aux prochaines formes que vous dessinerez. Sélectionnez une forme pour modifier la sienne.</p>${styleControls({ ...style }, "rect")}`)
          + section("Contenu", `<p class="de-note">${scene.shapes.length} élément(s). Outils à gauche ; Suppr pour effacer, Ctrl+D pour dupliquer, flèches pour déplacer (Maj = 10).</p>`);
      }
      const b = shapeBounds(s);
      const KIND: Record<string, string> = { rect: "Rectangle", ellipse: "Ellipse", line: "Ligne", arrow: "Flèche", polygon: "Polygone", polyline: "Ligne brisée", path: "Tracé libre", text: "Texte", pin: "Repère" };
      let h = section(KIND[s.kind], styleControls({ stroke: s.stroke, fill: s.fill, strokeWidth: s.strokeWidth, dash: s.dash ?? "", opacity: s.opacity ?? 1 }, s.kind));
      let content = "";
      if (s.kind === "text") content += row("Texte", `<textarea data-k="text" rows="3" maxlength="${DRAWING_LIMITS.maxText}">${escapeXml(s.text)}</textarea>`) + row("Taille", numIn("size", s.size, 6, 200)) + row("Alignement", sel("anchor", s.anchor, [["start", "Gauche"], ["middle", "Centré"], ["end", "Droite"]])) + check("bold", s.bold === true, "Gras") + `<div class="de-pair">${row("Fond", colorIn("bg", s.bg ?? "#fef3c7", s.bg ? "" : " disabled"))}${check("bgOn", Boolean(s.bg), "Avec fond")}</div>`;
      if (s.kind === "pin") content += row("Étiquette", `<input type="text" data-k="label" maxlength="80" value="${escapeXml(s.label ?? "")}">`);
      if (s.kind === "rect") content += row("Coins arrondis", numIn("r", s.r ?? 0, 0, 500));
      if (s.kind === "pin" && scene.geo) { const g = sceneToGeo(scene.geo, scene, s.x, s.y); content += row("Latitude (°)", numIn("lat", g.lat, -90, 90, 0.0001)) + row("Longitude (°)", numIn("lon", g.lon, -180, 180, 0.0001)); }
      if (content) h += section("Contenu", content);
      h += section("Position et taille", s.kind === "text" || s.kind === "pin"
        ? `<div class="de-grid2">${row("X", numIn("bx", s.x, -DRAWING_LIMITS.coord, DRAWING_LIMITS.coord))}${row("Y", numIn("by", s.y, -DRAWING_LIMITS.coord, DRAWING_LIMITS.coord))}</div>`
        : `<div class="de-grid2">${row("X", numIn("bx", b.x, -DRAWING_LIMITS.coord, DRAWING_LIMITS.coord))}${row("Y", numIn("by", b.y, -DRAWING_LIMITS.coord, DRAWING_LIMITS.coord))}${row("Largeur", numIn("bw", b.w, 1, DRAWING_LIMITS.coord))}${row("Hauteur", numIn("bh", b.h, 1, DRAWING_LIMITS.coord))}</div>`);
      h += section("Aperçu interactif", row("Info-bulle", `<input type="text" data-k="tip" maxlength="${DRAWING_LIMITS.maxTip}" value="${escapeXml(s.tip ?? "")}" placeholder="Texte affiché au survol">`)
        + check("draggable", s.draggable === true, "Déplaçable par l'utilisateur")
        + (s.draggable ? `<div class="de-answer">${s.answer ? `<p class="de-note">Cible définie en (${Math.round(s.answer.x)}, ${Math.round(s.answer.y)}).</p>${row("Tolérance (unités)", numIn("tol", s.answer.tol ?? 30, 4, 400))}${btn("answer-clear", "Effacer la cible")}` : `<p class="de-note">Placez l'étiquette au bon endroit puis fixez la cible : le bouton « Vérifier » de l'aperçu s'appuiera dessus.</p>`}${btn("answer-set", "Fixer la cible à la position actuelle")}</div>` : ""));
      h += section("Organisation", `<div class="de-btnrow">${btn("front", "Premier plan")}${btn("up", "Avancer")}${btn("down", "Reculer")}${btn("back", "Arrière-plan")}</div><div class="de-btnrow">${btn("duplicate", "Dupliquer")}${btn("delete", "Supprimer", ' class="de-danger"')}</div>`);
      return h;
    }
    function dessinPanel(): string {
      const g = scene.grid, it = scene.interaction;
      let h = section("Dimensions", `<div class="de-grid2">${row("Largeur", numIn("width", scene.width, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView))}${row("Hauteur", numIn("height", scene.height, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView))}</div>`
        + row("Remplissage du cadre", sel("fit", scene.fit, [["meet", "Proportions conservées"], ["stretch", "Étiré (formes simples)"]])));
      h += section("Fond", `<div class="de-pair">${row("Couleur", colorIn("background", scene.background === "transparent" ? "#ffffff" : scene.background, scene.background === "transparent" ? " disabled" : ""))}${check("bgTransparent", scene.background === "transparent", "Transparent")}</div>`
        + `<div class="de-pair"><label class="de-file">${scene.image ? "Remplacer l'image…" : "Image de fond…"}<input type="file" data-k="imageFile" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp" hidden></label>${scene.image ? btn("image-remove", "Retirer") + btn("image-fit-size", "Adapter le cadre") : ""}</div>`
        + (scene.image ? row("Ajustement", sel("imageFit", scene.imageFit ?? "contain", [["contain", "Entière"], ["cover", "Remplir (rogne)"], ["fill", "Étirée"]])) + row("Opacité de l'image (%)", numIn("imageOpacity", Math.round((scene.imageOpacity ?? 1) * 100), 5, 100, 5)) : "")
        + `<p class="de-note">Cartes et schémas : choisissez une image (PNG, JPEG, WebP…) puis posez des repères et des légendes dessus.</p>`);
      h += section("Grille", row("Type", sel("gridKind", g.kind, [["none", "Aucune"], ["square", "Carreaux"], ["dots", "Points"], ["seyes", "Seyès"], ["millimeter", "Millimétré"]]))
        + (g.kind === "none" ? "" : row(g.kind === "millimeter" ? "1 cm = (unités)" : "Pas (unités)", numIn("gridSize", g.size, 4, 1000)) + row("Couleur", colorIn("gridColor", g.color)) + check("gridSnap", g.snap, "Aimanter les formes à la grille")));
      h += section("Aperçu interactif", check("freehand", it.freehand, "Tracé à main levée (tableau blanc)")
        + (it.freehand ? `<div class="de-pair">${row("Couleur du crayon", colorIn("penColor", it.penColor))}</div>${row("Épaisseur du crayon", numIn("penWidth", it.penWidth, 1, 30, 0.5))}` : "")
        + check("check", it.check, "Bouton « Vérifier » (étiquettes à placer)"));
      h += section("Calibrage géographique", check("geoOn", Boolean(scene.geo), "Relier le dessin à des coordonnées")
        + (scene.geo ? `<p class="de-note">Latitudes et longitudes des bords de l'image (projection plate). Les repères affichent alors latitude et longitude.</p><div class="de-grid2">${row("Nord (°)", numIn("geoN", scene.geo.north, -90, 90, 0.0001))}${row("Sud (°)", numIn("geoS", scene.geo.south, -90, 90, 0.0001))}${row("Ouest (°)", numIn("geoW", scene.geo.west, -180, 180, 0.0001))}${row("Est (°)", numIn("geoE", scene.geo.east, -180, 180, 0.0001))}</div>` : ""));
      h += section("Accessibilité", row("Texte alternatif", `<textarea data-k="alt" rows="3" maxlength="300" placeholder="Décrivez le dessin pour les lecteurs d'écran">${escapeXml(scene.alt ?? "")}</textarea>`));
      h += section("Modèles", `<p class="de-note">Remplacer le dessin par un modèle de départ (annulable) :</p><div class="de-btnrow">${[["sketch", "Vide"], ["annotated", "Schéma"], ["map", "Carte"], ["flowchart", "Flux"], ["mindmap", "Carte mentale"]].map(([id, l]) => btn(`preset:${id}`, l)).join("")}</div>`);
      return h;
    }
    function errorOf(expr: string): string { const c = compileExpression(expr); return c.ok ? "" : c.error; }
    function reperePanel(): string {
      const p = scene.plot;
      let h = section("Repère cartésien", check("plotOn", Boolean(p), "Afficher un repère gradué")
        + `<p class="de-note">Pour les mathématiques et les sciences : axes, grille, courbes y = f(x) et points.</p>`);
      if (!p) return h;
      h += section("Fenêtre", `<div class="de-grid2">${row("x min", numIn("xmin", p.xmin, -1e9, 1e9, "any"))}${row("x max", numIn("xmax", p.xmax, -1e9, 1e9, "any"))}${row("y min", numIn("ymin", p.ymin, -1e9, 1e9, "any"))}${row("y max", numIn("ymax", p.ymax, -1e9, 1e9, "any"))}${row("Pas des x", numIn("xstep", p.xstep, 0.000001, 1e9, "any"))}${row("Pas des y", numIn("ystep", p.ystep, 0.000001, 1e9, "any"))}</div>`
        + check("plotAxes", p.axes, "Axes") + check("plotGrid", p.grid, "Grille") + check("plotLabels", p.labels, "Graduations et légende")
        + `<div class="de-grid2">${row("Nom de l'axe x", `<input type="text" data-k="xLabel" maxlength="30" value="${escapeXml(p.xLabel ?? "")}">`)}${row("Nom de l'axe y", `<input type="text" data-k="yLabel" maxlength="30" value="${escapeXml(p.yLabel ?? "")}">`)}</div>`);
      h += section("Courbes y = f(x)", p.functions.map((f, i) => `<div class="de-fn"><div class="de-pair"><input type="text" data-k="fn.expr" data-i="${i}" value="${escapeXml(f.expr)}" maxlength="${DRAWING_LIMITS.maxExpression}" aria-label="Formule ${i + 1}" placeholder="x^2/4 - 2">${colorIn("fn.color", f.color, ` data-i="${i}"`)}<button type="button" data-act="fn-remove" data-i="${i}" aria-label="Supprimer la courbe ${i + 1}">${rbIcon("close")}</button></div><div class="de-err" data-fn-msg="${i}" role="alert">${escapeXml(errorOf(f.expr))}</div></div>`).join("")
        + (p.functions.length < DRAWING_LIMITS.maxFunctions ? btn("fn-add", "Ajouter une courbe", "", "plus") : "")
        + `<p class="de-note">Écrivez : <code>2x+1</code>, <code>x^2</code>, <code>sin(x)</code>, <code>√x</code>, <code>abs(x)</code>, <code>ln(x)</code>, <code>pi</code>. La virgule décimale (0,5) est acceptée.</p>`);
      h += section("Points", p.points.map((pt, i) => `<div class="de-pair"><input type="number" data-k="pt.x" data-i="${i}" value="${pt.x}" step="any" aria-label="x du point ${i + 1}"><input type="number" data-k="pt.y" data-i="${i}" value="${pt.y}" step="any" aria-label="y du point ${i + 1}"><input type="text" data-k="pt.label" data-i="${i}" value="${escapeXml(pt.label ?? "")}" maxlength="40" aria-label="Nom du point ${i + 1}" placeholder="A">${colorIn("pt.color", pt.color, ` data-i="${i}"`)}<button type="button" data-act="pt-remove" data-i="${i}" aria-label="Supprimer le point ${i + 1}">${rbIcon("close")}</button></div>`).join("")
        + (p.points.length < DRAWING_LIMITS.maxPlotPoints ? btn("pt-add", "Ajouter un point", "", "plus") : ""));
      return h;
    }
    function renderPanel() {
      panel.innerHTML = tab === "element" ? elementPanel() : tab === "dessin" ? dessinPanel() : reperePanel();
      syncButtons();
    }
    function renderAll() { renderSurface(); renderPanel(); syncButtons(); }

    // ───────────── Champs ─────────────
    const STRUCTURAL = new Set(["strokeNone", "fillNone", "draggable", "bgOn", "geoOn", "plotOn", "freehand", "check", "gridKind", "bgTransparent", "fit", "imageFit"]);
    type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const val = (el: FieldEl) => el.value;
    const numVal = (el: FieldEl): number | null => { const n = Number(el.value); return el.value.trim() !== "" && Number.isFinite(n) ? n : null; };
    const isChecked = (el: FieldEl) => el instanceof HTMLInputElement && el.checked;
    const colorOf = (k: string, fallback: string) => panel.querySelector<HTMLInputElement>(`input[data-k="${k}"]`)?.value ?? fallback;

    function applyStyleField(k: string, el: FieldEl): boolean {
      const target = selShape();
      const set = (patch: Record<string, unknown>) => { if (target) setShape(target.id, patch); else for (const [pk, pv] of Object.entries(patch)) (style as unknown as Record<string, unknown>)[pk] = pv ?? (pk === "dash" ? "" : undefined); };
      switch (k) {
        case "stroke": set({ stroke: val(el) }); return true;
        case "fill": set({ fill: val(el) }); return true;
        case "strokeNone": set({ stroke: isChecked(el) ? "none" : colorOf("stroke", "#2563eb") }); return true;
        case "fillNone": set({ fill: isChecked(el) ? "none" : colorOf("fill", "#dbeafe") }); return true;
        case "strokeWidth": { const n = numVal(el); if (n !== null) set({ strokeWidth: clampNumber(n, 0, 40, 2) }); return true; }
        case "dash": set({ dash: val(el) || undefined }); return true;
        case "opacity": { const n = numVal(el); if (n !== null) set({ opacity: clampNumber(n, 5, 100, 100) / 100 }); return true; }
      }
      return false;
    }
    function applyShapeField(s: DrawShape, k: string, el: FieldEl): boolean {
      switch (k) {
        case "text": setShape(s.id, { text: val(el) || " " }); return true;
        case "size": { const n = numVal(el); if (n !== null) setShape(s.id, { size: n }); return true; }
        case "anchor": setShape(s.id, { anchor: val(el) }); return true;
        case "bold": setShape(s.id, { bold: isChecked(el) }); return true;
        case "bg": setShape(s.id, { bg: val(el) }); return true;
        case "bgOn": setShape(s.id, { bg: isChecked(el) ? colorOf("bg", "#fef3c7") : undefined }); return true;
        case "label": setShape(s.id, { label: val(el) }); return true;
        case "r": { const n = numVal(el); if (n !== null) setShape(s.id, { r: n }); return true; }
        case "tip": setShape(s.id, { tip: val(el) }); return true;
        case "draggable": setShape(s.id, { draggable: isChecked(el) }); return true;
        case "tol": { const n = numVal(el); if (n !== null && s.answer) setShape(s.id, { answer: { ...s.answer, tol: n } }); return true; }
        case "lat": case "lon": {
          if (!scene.geo || s.kind !== "pin") return false;
          const cur = sceneToGeo(scene.geo, scene, s.x, s.y), n = numVal(el);
          if (n === null) return true;
          const [x, y] = geoToScene(scene.geo, scene, k === "lat" ? n : cur.lat, k === "lon" ? n : cur.lon);
          setShape(s.id, { x, y }); return true;
        }
        case "bx": case "by": case "bw": case "bh": {
          const n = numVal(el);
          if (n === null) return true;
          const b = shapeBounds(s);
          const ni = scene.shapes.findIndex((o) => o.id === s.id);
          if (s.kind === "text" || s.kind === "pin") scene.shapes[ni] = k === "bx" ? { ...s, x: n } : k === "by" ? { ...s, y: n } : s;
          else {
            const to = { x: k === "bx" ? n : b.x, y: k === "by" ? n : b.y, w: k === "bw" ? Math.max(1, n) : b.w, h: k === "bh" ? Math.max(1, n) : b.h };
            scene.shapes[ni] = scaleShape(s, b, to);
          }
          return true;
        }
      }
      return false;
    }
    function ensurePlot(): PlotSettings { if (!scene.plot) scene.plot = clone(presetScene("cartesian").scene.plot!); return scene.plot; }

    function applySceneField(k: string, el: FieldEl, idx: number): boolean {
      const n = numVal(el);
      const p = scene.plot;
      switch (k) {
        case "width": if (n !== null) scene.width = Math.round(clampNumber(n, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, scene.width)); return true;
        case "height": if (n !== null) scene.height = Math.round(clampNumber(n, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, scene.height)); return true;
        case "fit": scene.fit = val(el) === "stretch" ? "stretch" : "meet"; return true;
        case "background": scene.background = val(el); return true;
        case "bgTransparent": scene.background = isChecked(el) ? "transparent" : colorOf("background", "#ffffff"); return true;
        case "imageFit": scene.imageFit = val(el) as "contain" | "cover" | "fill"; return true;
        case "imageOpacity": if (n !== null) scene.imageOpacity = clampNumber(n, 5, 100, 100) / 100; return true;
        case "gridKind": scene.grid.kind = val(el) as DrawingScene["grid"]["kind"]; return true;
        case "gridSize": if (n !== null) scene.grid.size = clampNumber(n, 4, 1000, 20); return true;
        case "gridColor": scene.grid.color = val(el); return true;
        case "gridSnap": scene.grid.snap = isChecked(el); return true;
        case "freehand": scene.interaction.freehand = isChecked(el); return true;
        case "check": scene.interaction.check = isChecked(el); return true;
        case "penColor": scene.interaction.penColor = val(el); return true;
        case "penWidth": if (n !== null) scene.interaction.penWidth = clampNumber(n, 1, 30, 3); return true;
        case "alt": scene.alt = val(el).slice(0, 300); return true;
        case "geoOn": scene.geo = isChecked(el) ? { north: 10, south: -10, west: -10, east: 10 } : undefined; return true;
        case "geoN": case "geoS": case "geoW": case "geoE": {
          if (!scene.geo || n === null) return true;
          const next = { ...scene.geo, [k === "geoN" ? "north" : k === "geoS" ? "south" : k === "geoW" ? "west" : "east"]: n };
          if (isValidGeo(next)) scene.geo = next; else say("Le nord doit dépasser le sud et l'est dépasser l'ouest.");
          return true;
        }
        case "plotOn": if (isChecked(el)) ensurePlot(); else scene.plot = undefined; return true;
        case "xmin": case "xmax": case "ymin": case "ymax": case "xstep": case "ystep": {
          if (!p || n === null) return true;
          const next = { ...p, [k]: n };
          if (next.xmax - next.xmin > 1e-6 && next.ymax - next.ymin > 1e-6 && next.xstep > 0 && next.ystep > 0) scene.plot = next; else say("Les bornes min doivent être inférieures aux bornes max.");
          return true;
        }
        case "plotAxes": if (p) p.axes = isChecked(el); return true;
        case "plotGrid": if (p) p.grid = isChecked(el); return true;
        case "plotLabels": if (p) p.labels = isChecked(el); return true;
        case "xLabel": if (p) p.xLabel = val(el).slice(0, 30) || undefined; return true;
        case "yLabel": if (p) p.yLabel = val(el).slice(0, 30) || undefined; return true;
        case "fn.expr": {
          if (!p || !p.functions[idx]) return true;
          p.functions[idx].expr = val(el).slice(0, DRAWING_LIMITS.maxExpression);
          const msg = panel.querySelector<HTMLElement>(`[data-fn-msg="${idx}"]`);
          if (msg) msg.textContent = errorOf(p.functions[idx].expr);
          return true;
        }
        case "fn.color": if (p?.functions[idx]) p.functions[idx].color = val(el); return true;
        case "pt.x": case "pt.y": if (p?.points[idx] && n !== null) p.points[idx][k === "pt.x" ? "x" : "y"] = n; return true;
        case "pt.label": if (p?.points[idx]) p.points[idx].label = val(el).slice(0, 40) || undefined; return true;
        case "pt.color": if (p?.points[idx]) p.points[idx].color = val(el); return true;
      }
      return false;
    }

    function onField(e: Event, final: boolean) {
      const el = e.target as FieldEl;
      const k = el.dataset?.k;
      if (!k || !(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
      if (k === "imageFile") { if (final) void importImage(el as HTMLInputElement); return; }
      if (!editOpen) { pushUndo(); editOpen = true; }
      const idx = Number(el.dataset.i ?? -1);
      const s = selShape();
      let handled = tab === "element" ? (applyStyleField(k, el) || (s ? applyShapeField(s, k, el) : false)) : false;
      if (!handled) handled = applySceneField(k, el, idx);
      if (final) editOpen = false;
      scene = sanitizeDrawingScene(scene); // la scène est modifiée sur place pendant la saisie : on la repasse par l'assainissement
      renderSurface();
      if (final && (STRUCTURAL.has(k) || k === "tol" || k === "width" || k === "height")) renderPanel();
    }

    async function importImage(input: HTMLInputElement) {
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      try {
        const data = await readImage(file);
        const test = sanitizeDrawingScene({ ...scene, image: data });
        if (!test.image) { say("Image refusée : format ou taille non pris en charge."); return; }
        pushUndo();
        scene.image = test.image; scene.imageFit = scene.imageFit ?? "contain";
        if (scene.shapes.length === 0 && !scene.plot) await fitSceneToImage();
        renderAll(); fit(); say("Image de fond ajoutée.");
      } catch (err) { say(err instanceof Error ? err.message : "Image illisible."); }
    }
    async function fitSceneToImage() {
      if (!scene.image) return;
      const { w, h } = await loadImageSize(scene.image);
      const k = 800 / Math.max(w, h);
      scene.width = Math.round(clampNumber(w * k, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, scene.width));
      scene.height = Math.round(clampNumber(h * k, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, scene.height));
    }

    // ───────────── Boutons ─────────────
    async function onAct(act: string, i: number) {
      const s = selShape();
      if (act.startsWith("preset:")) {
        const preset = act.slice(7) as Parameters<typeof presetScene>[0];
        pushUndo(); const keepImage = scene.image;
        scene = presetScene(preset).scene; if (keepImage && preset !== "sketch") scene.image = keepImage;
        selection = null; renderAll(); fit(); say("Modèle appliqué (annulable).");
        return;
      }
      switch (act) {
        case "delete": removeSelected(); return;
        case "duplicate": duplicateSelected(); return;
        case "front": case "back": case "up": case "down": reorder(act); return;
        case "answer-set": if (s) { pushUndo(); const [x, y] = shapeAnchor(s); setShape(s.id, { answer: { x, y, tol: s.answer?.tol ?? 30 } }); renderAll(); say("Cible fixée."); } return;
        case "answer-clear": if (s) { pushUndo(); setShape(s.id, { answer: undefined }); renderAll(); } return;
        case "image-remove": pushUndo(); delete scene.image; delete scene.imageFit; delete scene.imageOpacity; renderAll(); return;
        case "image-fit-size": pushUndo(); await fitSceneToImage(); renderAll(); fit(); return;
        case "fn-add": { const p = ensurePlot(); if (p.functions.length < DRAWING_LIMITS.maxFunctions) { pushUndo(); p.functions.push({ expr: "x", color: DEFAULT_PALETTE[(p.functions.length + 1) % DEFAULT_PALETTE.length], width: 2.5 }); renderAll(); } return; }
        case "fn-remove": if (scene.plot) { pushUndo(); scene.plot.functions.splice(i, 1); renderAll(); } return;
        case "pt-add": { const p = ensurePlot(); if (p.points.length < DRAWING_LIMITS.maxPlotPoints) { pushUndo(); p.points.push({ x: 0, y: 0, color: "#dc2626", label: String.fromCharCode(65 + (p.points.length % 26)) }); renderAll(); } return; }
        case "pt-remove": if (scene.plot) { pushUndo(); scene.plot.points.splice(i, 1); renderAll(); } return;
      }
    }

    // ───────────── Fermeture ─────────────
    function close(result: DrawingScene | null) {
      clearTimeout(discardTimer);
      document.removeEventListener("keydown", onKey, true);
      dialog.close(); dialog.remove();
      resolve(result);
    }
    function onKey(e: KeyboardEvent) {
      if (!dialog.open) return;
      const t = e.target as HTMLElement;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !typing && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && !typing && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (mod && !typing && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateSelected(); return; }
      if (typing) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (polyPoints.length || draft) cancelDraft(); else if (tool !== "select") { tool = "select"; syncButtons(); } else if (selection) { selection = null; renderAll(); } return; }
      if (e.key === "Enter" && (tool === "polygon" || tool === "polyline") && polyPoints.length) { e.preventDefault(); finishPoly(tool === "polygon"); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && selection) { e.preventDefault(); removeSelected(); return; }
      if (e.key.startsWith("Arrow") && selection && tool === "select") {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        nudge(e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0, e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0);
        return;
      }
      if (!mod && !e.altKey && e.key.length === 1) {
        const found = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
        if (found) { tool = found.id; cancelDraft(); syncButtons(); }
      }
    }
    document.addEventListener("keydown", onKey, true);

    dialog.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      const toolBtn = target.closest<HTMLElement>("[data-tool]");
      if (toolBtn) { tool = toolBtn.dataset.tool as Tool; cancelDraft(); syncButtons(); return; }
      const tabBtn = target.closest<HTMLElement>("[data-tab]");
      if (tabBtn) { tab = tabBtn.dataset.tab as Tab; renderPanel(); return; }
      const act = target.closest<HTMLElement>("[data-act]");
      if (act) { void onAct(act.dataset.act!, Number(act.dataset.i ?? -1)); return; }
      const de = target.closest<HTMLElement>("[data-de]")?.dataset.de;
      switch (de) {
        case "undo": undo(); break;
        case "redo": redo(); break;
        case "zoom-in": setZoom(zoom * 1.25); break;
        case "zoom-out": setZoom(zoom / 1.25); break;
        case "zoom-fit": fit(); break;
        case "apply": { if (textInput) textInput.blur(); close(sanitizeDrawingScene(scene)); break; }
        case "cancel": {
          if (undoStack.length === 0 || discardArmed) { close(null); break; }
          discardArmed = true;
          const b = $<HTMLButtonElement>('[data-de="cancel"]'); b.textContent = "Abandonner ? Cliquez de nouveau"; b.classList.add("de-danger");
          discardTimer = window.setTimeout(() => { discardArmed = false; b.textContent = "Annuler les modifications"; b.classList.remove("de-danger"); }, 3500);
          break;
        }
      }
    });
    panel.addEventListener("input", (e) => onField(e, false));
    panel.addEventListener("change", (e) => onField(e, true));
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); }); // Échap est géré par onKey : aucune perte accidentelle

    renderAll();
    dialog.showModal();
    requestAnimationFrame(() => { fit(); $<HTMLElement>(`[data-tool="select"]`).focus(); });
  });
}

