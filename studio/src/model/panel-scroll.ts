/** Défilement propre à un panneau (barre latérale, zone de contenu, carte…). */
export type PanelScroll = "vertical" | "horizontal" | "both";

export const isPanelScroll = (v: unknown): v is PanelScroll => v === "vertical" || v === "horizontal" || v === "both";

export const overflowCss = (s: PanelScroll) =>
  `overflow-x:${s === "vertical" ? "hidden" : "auto"};overflow-y:${s === "horizontal" ? "hidden" : "auto"};`;

interface Item { id: string; type: string; x: number; y: number; panelScroll?: PanelScroll; hostId?: string }

/** Composants d'un panneau défilant : hébergés, ou libres, posés sur lui et dessinés au-dessus. */
export function panelMembers<T extends Item>(panel: T, all: readonly T[]): T[] {
  const box = panel as T & { width: number; height: number };
  const start = all.indexOf(panel);
  return all.filter((w, i) => w !== panel && (w.hostId === panel.id
    || (!w.hostId && i > start && w.x >= box.x && w.x < box.x + box.width && w.y >= box.y && w.y < box.y + box.height)));
}

/** Rattache au panneau les composants libres posés sur lui et dessinés au-dessus. */
export function adoptChildren(panel: Item, all: Item[]): void {
  const box = panel as Item & { width: number; height: number };
  for (const w of all.slice(all.indexOf(panel) + 1)) {
    if (!w.hostId && w.x >= box.x && w.x < box.x + box.width && w.y >= box.y && w.y < box.y + box.height) w.hostId = panel.id;
  }
}

const positions = new Map<string, [number, number]>();

/** Aperçu et application : déplace les composants hébergés dans la zone défilante de leur panneau. */
export function mountPanelScroll(canvas: HTMLElement, widgets: readonly Item[]): void {
  const element = (id: string) => canvas.querySelector<HTMLElement>(`[data-widget="${CSS.escape(id)}"]`);
  // Mesurer avant tout déplacement : les panneaux imbriqués gardent ainsi leur place.
  const plans = widgets.filter((w) => isPanelScroll(w.panelScroll)).flatMap((panel) => {
    const host = element(panel.id);
    if (!host) return [];
    const children = panelMembers(panel, widgets).flatMap((w) => {
      const el = element(w.id);
      return el ? [{ el, left: el.offsetLeft - host.offsetLeft, top: el.offsetTop - host.offsetTop, width: el.offsetWidth, height: el.offsetHeight }] : [];
    });
    return [{ panel, host, children }];
  });
  for (const { panel, host, children } of plans) {
    const css = overflowCss(panel.panelScroll!);
    const nav = host.querySelector<HTMLElement>(":scope > nav");
    let box = nav;
    if (children.length || !nav) {
      box = document.createElement("div");
      box.style.cssText = "position:absolute;inset:0;border-radius:inherit;";
      host.appendChild(box);
      for (const { el, left, top, width, height } of children) {
        Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, right: "auto", bottom: "auto" });
        box.appendChild(el);
      }
    }
    if (!box) continue;
    box.style.cssText += css;
    const saved = positions.get(panel.id);
    if (saved) [box.scrollLeft, box.scrollTop] = saved;
    const scroller = box;
    scroller.addEventListener("scroll", () => positions.set(panel.id, [scroller.scrollLeft, scroller.scrollTop]), { passive: true });
  }
}
