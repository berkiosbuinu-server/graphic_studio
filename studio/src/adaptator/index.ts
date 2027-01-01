/**
 * Adaptateur de cibles : réorganise une interface conçue en « absolu » pour un écran plus étroit
 * (mobile, tablette). Logique pure, sans DOM. Équivalent Flutter : bridge/adaptator/berkios_adaptator.dart.
 */
export type TargetDevice = "design" | "mobile" | "tablet" | "desktop";

export interface AdaptItem { id: string; type: string; x: number; y: number; width: number; height: number; hostId?: string; visible?: boolean; panelScroll?: string }
export interface AdaptRect { x: number; y: number; width: number; height: number }
export interface AdaptResult { rects: Map<string, AdaptRect>; height: number }

const MARGIN = 12, GAP = 10, TOUCH = 44;
const TOUCH_TYPES = /button|input|select|textfield|date|search|password|switch|checkbox|radio/i;

/** Seuls le mobile et la tablette réorganisent, et seulement si l'écran est plus étroit que la conception. */
export function needsAdaptation(device: TargetDevice, designWidth: number, viewportWidth: number): boolean {
  return (device === "mobile" || device === "tablet") && viewportWidth < designWidth - 1;
}

interface Node { item: AdaptItem; children: Node[] }

const contains = (box: AdaptItem, w: AdaptItem) => w.x >= box.x && w.x < box.x + box.width && w.y >= box.y && w.y < box.y + box.height;

/** Arbre des composants : un composant posé sur un autre (ou rattaché par hostId) suit son conteneur. */
function tree(items: readonly AdaptItem[]): Node[] {
  const nodes = items.map((item) => ({ item, children: [] as Node[] }));
  const roots: Node[] = [];
  nodes.forEach((node, i) => {
    let parent = nodes.find((n) => n !== node && n.item.id === node.item.hostId);
    if (!parent) {
      for (let j = i - 1; j >= 0; j--) {
        const p = nodes[j].item;
        if (contains(p, node.item) && p.width * p.height > node.item.width * node.item.height) { parent = nodes[j]; break; }
      }
    }
    (parent ? parent.children : roots).push(node);
  });
  return roots;
}

/** Regroupe en lignes les composants qui se chevauchent verticalement, puis trie de gauche à droite. */
function rows(nodes: Node[]): Node[][] {
  const out: { bottom: number; list: Node[] }[] = [];
  for (const n of [...nodes].sort((a, b) => a.item.y - b.item.y || a.item.x - b.item.x)) {
    const last = out[out.length - 1];
    if (last && n.item.y < last.bottom - Math.min(n.item.height, TOUCH) / 2) {
      last.list.push(n);
      last.bottom = Math.max(last.bottom, n.item.y + n.item.height);
    } else out.push({ bottom: n.item.y + n.item.height, list: [n] });
  }
  return out.map((r) => r.list.sort((a, b) => a.item.x - b.item.x));
}

function shift(nodes: Node[], dx: number, dy: number, rects: Map<string, AdaptRect>): void {
  for (const { item, children } of nodes) {
    rects.set(item.id, { x: Math.round(item.x + dx), y: Math.round(item.y + dy), width: item.width, height: item.height });
    shift(children, dx, dy, rects);
  }
}

/** Place des nœuds dans une largeur donnée ; renvoie le bas du contenu. */
function flow(nodes: Node[], left: number, top: number, avail: number, designWidth: number, touch: number, rects: Map<string, AdaptRect>): number {
  let y = top;
  for (const row of rows(nodes)) {
    // Découpe la ligne d'origine en autant de lignes que l'écran l'exige.
    const lines: Node[][] = [[]];
    let used = 0;
    for (const n of row) {
      const w = Math.min(n.item.width, avail);
      const line = lines[lines.length - 1];
      if (line.length && used + GAP + w > avail) { lines.push([n]); used = w; }
      else { used += (line.length ? GAP : 0) + w; line.push(n); }
    }
    for (const line of lines) {
      let x = left, lineHeight = 0;
      for (const n of line) {
        const it = n.item;
        let width = Math.min(it.width, avail);
        // Seul sur sa ligne et large : il occupe toute la largeur.
        if (line.length === 1 && (width > avail * 0.5 || it.width > designWidth * 0.5) && !/image|icon|avatar|qr/i.test(it.type)) width = avail;
        let height = it.height;
        if (/image|avatar|qr|video/i.test(it.type) && width < it.width) height = Math.round(it.height * width / it.width);
        if (TOUCH_TYPES.test(it.type)) height = Math.max(height, touch);
        if (it.panelScroll === "horizontal") {
          // Bandeau à défilement horizontal : son contenu garde sa place, on le fait glisser.
          shift(n.children, x - it.x, y - it.y, rects);
        } else if (n.children.length) {
          const inner = Math.min(MARGIN, Math.floor(width / 10));
          // Marge haute du conteneur conservée (titre d'une carte, d'un panneau…).
          const head = Math.max(inner, Math.min(56, Math.min(...n.children.map((c) => c.item.y)) - it.y));
          height = flow(n.children, x + inner, y + head, width - inner * 2, it.width, touch, rects) + inner - y;
        }
        rects.set(it.id, { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
        x += width + GAP;
        lineHeight = Math.max(lineHeight, height);
      }
      y += lineHeight + GAP;
    }
  }
  return nodes.length ? y - GAP : y;
}

/** Calcule la position de chaque composant pour un écran de largeur `viewportWidth`. `footerId` est placé en fin de page. */
export function adaptLayout(items: readonly AdaptItem[], designWidth: number, viewportWidth: number, viewportHeight: number, footerId?: string, touch = TOUCH): AdaptResult {
  const shown = items.filter((w) => w.visible !== false);
  const rects = new Map<string, AdaptRect>();
  const roots = tree(shown);
  const footer = roots.find((n) => n.item.id === footerId);
  let bottom = flow(roots.filter((n) => n !== footer), MARGIN, MARGIN, viewportWidth - MARGIN * 2, designWidth, touch, rects) + MARGIN;
  if (footer) {
    const y = Math.max(bottom, viewportHeight - footer.item.height);
    rects.set(footer.item.id, { x: 0, y, width: viewportWidth, height: footer.item.height });
    const end = footer.children.length ? flow(footer.children, MARGIN, y + 4, viewportWidth - MARGIN * 2, footer.item.width, 0, rects) + 4 : y + footer.item.height;
    rects.get(footer.item.id)!.height = Math.max(footer.item.height, end - y);
    bottom = y + rects.get(footer.item.id)!.height;
  }
  return { rects, height: Math.max(viewportHeight, Math.round(bottom)) };
}
