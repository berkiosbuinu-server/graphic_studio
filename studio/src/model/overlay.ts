/** Géométrie des interfaces « modale » et « panneau latéral » affichées par-dessus une page (mode Aperçu / Application). */
import type { InterfaceKind } from "./project.ts";

/** Hauteur (px écran) de la barre de titre d'une fenêtre modale / d'un panneau. */
export const OVERLAY_HEAD = 34;

/**
 * Index de la page de base dans la pile (du bas vers le haut, l'interface active en dernier) :
 * on remonte tant que l'interface est une modale / un panneau et qu'il existe une interface en dessous.
 */
export function overlayBaseIndex(kinds: readonly InterfaceKind[]): number {
  let i = kinds.length - 1;
  while (i > 0 && kinds[i] !== "page") i--;
  return Math.max(0, i);
}

export interface OverlayPlacement {
  /** Cadre de la fenêtre / du panneau (barre de titre incluse), en px écran dans la scène. */
  frame: { left: number; top: number; width: number; height: number };
  /** Origine du canevas de l'interface (sous la barre de titre), en px écran. */
  content: { left: number; top: number };
}

export function placeOverlay(kind: InterfaceKind, width: number, height: number, baseWidth: number, baseHeight: number, zoom: number): OverlayPlacement {
  const w = width * zoom;
  const h = height * zoom;
  const bw = baseWidth * zoom;
  const bh = baseHeight * zoom;
  if (kind === "drawer") {
    const left = Math.max(0, bw - w);
    return { frame: { left, top: 0, width: w, height: bh }, content: { left, top: OVERLAY_HEAD } };
  }
  const left = Math.max(0, (bw - w) / 2);
  const top = Math.max(0, (bh - (h + OVERLAY_HEAD)) / 2);
  return { frame: { left, top, width: w, height: h + OVERLAY_HEAD }, content: { left, top: top + OVERLAY_HEAD } };
}
