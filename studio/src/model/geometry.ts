// Géométrie pure (sans DOM) : déplacement et redimensionnement des composants.
export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const HANDLES: readonly Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
export const MIN_SIZE = 16;

export function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/** Aligne sur la grille (grid <= 1 : simple arrondi à l'entier). */
export function snap(value: number, grid: number): number {
  return grid > 1 ? Math.round(value / grid) * grid : Math.round(value);
}

/** Déplace un rectangle en le gardant entièrement dans les limites du canevas. */
export function moveRect(r: Rect, dx: number, dy: number, bounds: Size, grid: number): Rect {
  const x = clamp(snap(r.x + dx, grid), 0, bounds.width - r.width);
  const y = clamp(snap(r.y + dy, grid), 0, bounds.height - r.height);
  return { x, y, width: r.width, height: r.height };
}

/** Redimensionne depuis une poignée ; les bords (pas les tailles) sont alignés sur la grille. */
export function resizeRect(r: Rect, handle: Handle, dx: number, dy: number, bounds: Size, grid: number, min = MIN_SIZE): Rect {
  let left = r.x, top = r.y, right = r.x + r.width, bottom = r.y + r.height;
  if (handle.includes("w")) left = clamp(snap(left + dx, grid), 0, right - min);
  if (handle.includes("e")) right = clamp(snap(right + dx, grid), left + min, bounds.width);
  if (handle.includes("n")) top = clamp(snap(top + dy, grid), 0, bottom - min);
  if (handle.includes("s")) bottom = clamp(snap(bottom + dy, grid), top + min, bounds.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
