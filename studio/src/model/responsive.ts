/** Moteur responsive (v0.7.71) : ancrages, points de rupture, dispositions flex/grille. Logique pure, sans DOM. */
import type { BerkiosWidget, CanvasSettings, InterfaceLayout, WidgetAnchors } from "./project.ts";

export type DeviceId = "design" | "mobile" | "tablet" | "desktop";
export interface DevicePreset { id: DeviceId; label: string; width: number; height: number }
export const DEVICE_PRESETS: readonly DevicePreset[] = [
  { id: "design", label: "Taille de conception", width: 0, height: 0 },
  { id: "mobile", label: "Mobile (390 × 844)", width: 390, height: 844 },
  { id: "tablet", label: "Tablette (820 × 1180)", width: 820, height: 1180 },
  { id: "desktop", label: "Bureau (1440 × 900)", width: 1440, height: 900 },
];
export const DEFAULT_BREAKPOINTS = { mobile: 600, tablet: 900 } as const;
export const MIN_WIDGET = 16;

/** Ancrage par défaut : haut + gauche (comportement historique, rien ne bouge). */
export const DEFAULT_ANCHORS: Required<WidgetAnchors> = { left: true, right: false, top: true, bottom: false };

export function anchorsOf(w: Pick<BerkiosWidget, "anchors">): Required<WidgetAnchors> {
  if (!w.anchors) return { ...DEFAULT_ANCHORS };
  return { left: w.anchors.left === true, right: w.anchors.right === true, top: w.anchors.top === true, bottom: w.anchors.bottom === true };
}

export function devicePreset(id: DeviceId): DevicePreset { return DEVICE_PRESETS.find((d) => d.id === id) ?? DEVICE_PRESETS[0]; }

/** Taille de la fenêtre simulée ; « design » conserve la taille du canevas. */
export function viewportFor(id: DeviceId, design: CanvasSettings): { width: number; height: number } {
  const d = devicePreset(id);
  return d.width > 0 ? { width: d.width, height: d.height } : { width: design.width, height: design.height };
}

export interface ResolvedRect { x: number; y: number; width: number; height: number }

/**
 * Position d'un composant en mode « absolu » quand la fenêtre n'a pas la taille du canevas.
 * Règles (comme les ancrages WinForms/Delphi) : gauche+droite → s'étire ; droite seule → suit le bord droit ;
 * aucun des deux → reste centré proportionnellement. Idem à la verticale avec haut/bas.
 */
export function resolveRect(w: BerkiosWidget, design: { width: number; height: number }, viewport: { width: number; height: number }): ResolvedRect {
  const a = anchorsOf(w);
  const dx = viewport.width - design.width;
  const dy = viewport.height - design.height;
  let { x, y, width, height } = w;
  if (a.left && a.right) width = Math.max(MIN_WIDGET, width + dx);
  else if (a.right) x += dx;
  else if (!a.left) x += dx / 2;
  if (a.top && a.bottom) height = Math.max(MIN_WIDGET, height + dy);
  else if (a.bottom) y += dy;
  else if (!a.top) y += dy / 2;
  // Jamais de débordement horizontal sur une fenêtre plus étroite que le canevas : le composant se rétrécit puis se recale dans la fenêtre.
  if (viewport.width < design.width) {
    width = Math.min(width, Math.max(MIN_WIDGET, viewport.width));
    if (x + width > viewport.width) x = viewport.width - width;
  }
  return { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)), width: Math.round(width), height: Math.round(height) };
}

export function breakpointsOf(layout?: InterfaceLayout): { mobile: number; tablet: number } {
  return { mobile: layout?.breakpoints?.mobile ?? DEFAULT_BREAKPOINTS.mobile, tablet: layout?.breakpoints?.tablet ?? DEFAULT_BREAKPOINTS.tablet };
}

/** Une ligne devient une colonne sous le point de rupture « mobile ». */
export function effectiveDirection(layout: InterfaceLayout | undefined, viewportWidth: number): "row" | "column" {
  const wanted = layout?.direction === "row" ? "row" : "column";
  return wanted === "row" && viewportWidth < breakpointsOf(layout).mobile ? "column" : wanted;
}

/** Colonnes de la grille : 1 sous « mobile », 2 au maximum sous « tablet », sinon la valeur configurée. */
export function effectiveColumns(layout: InterfaceLayout | undefined, viewportWidth: number): number {
  const base = Math.max(1, Math.min(24, Math.round(layout?.columns ?? 2)));
  const bp = breakpointsOf(layout);
  if (viewportWidth < bp.mobile) return 1;
  if (viewportWidth < bp.tablet) return Math.min(base, 2);
  return base;
}

const ALIGN_CSS = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" } as const;
const JUSTIFY_CSS = { start: "flex-start", center: "center", end: "flex-end", between: "space-between", around: "space-around" } as const;

/** CSS du conteneur (canevas) pour les modes flex et grille ; chaîne vide en mode absolu. */
export function canvasLayoutCss(layout: InterfaceLayout | undefined, widgets: readonly BerkiosWidget[], viewportWidth: number): string {
  const mode = layout?.mode ?? "absolute";
  const gap = layout?.gap ?? 12;
  if (mode === "flex") {
    const dir = effectiveDirection(layout, viewportWidth);
    return `display:flex;flex-direction:${dir};flex-wrap:${dir === "row" ? "wrap" : "nowrap"};gap:${gap}px;padding:${gap}px;box-sizing:border-box;overflow:auto;align-items:${ALIGN_CSS[layout?.align ?? "stretch"]};justify-content:${JUSTIFY_CSS[layout?.justify ?? "start"]};`;
  }
  if (mode === "grid") {
    const rowHeight = Math.max(40, ...widgets.map((w) => w.height));
    return `display:grid;grid-template-columns:repeat(${effectiveColumns(layout, viewportWidth)},minmax(0,1fr));grid-auto-rows:${rowHeight}px;gap:${gap}px;padding:${gap}px;box-sizing:border-box;overflow:auto;`;
  }
  return "";
}

/** CSS de position d'un composant selon le mode de disposition de l'interface. */
export function placementStyle(w: BerkiosWidget, design: CanvasSettings, viewport: { width: number; height: number }, layout: InterfaceLayout | undefined): string {
  const mode = layout?.mode ?? "absolute";
  if (mode === "flex") {
    const grow = w.layout?.grow ?? 0;
    const dir = effectiveDirection(layout, viewport.width);
    const stretchColumn = dir === "column" && (layout?.align ?? "stretch") === "stretch";
    const size = grow > 0 && dir === "row" ? `flex:${grow} 1 0;min-width:0;` : stretchColumn ? "" : `width:${w.width}px;max-width:100%;flex:0 0 auto;`;
    return `position:relative;left:auto;top:auto;height:${w.height}px;${size}`;
  }
  if (mode === "grid") return `position:relative;left:auto;top:auto;width:auto;height:auto;`;
  const r = resolveRect(w, design, viewport);
  return `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;`;
}
