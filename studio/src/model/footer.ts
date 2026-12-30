/** Pied de page (barre d'état…) : reste en bas de la zone visible, sur toute la largeur. */
interface Item { id: string; x: number; y: number; width: number; height: number; hostId?: string }

/** Le pied de page et les composants qui lui sont rattachés ou posés dessus. */
export function footerMembers<T extends Item>(footer: T, all: readonly T[]): T[] {
  return all.filter((w) => w.id === footer.id || w.hostId === footer.id
    || (!w.hostId && w.x >= footer.x && w.x < footer.x + footer.width && w.y >= footer.y && w.y < footer.y + footer.height));
}

let update: (() => void) | null = null;
let listening = false;

export function mountFooter<T extends Item>(canvas: HTMLElement, footer: T | undefined, all: readonly T[]): void {
  update = null;
  if (!footer) return;
  const element = (id: string) => canvas.querySelector<HTMLElement>(`:scope > [data-widget="${CSS.escape(id)}"]`);
  const host = element(footer.id);
  if (!host) return;
  const left = host.offsetLeft, top = host.offsetTop, height = host.offsetHeight;
  const members = footerMembers(footer, all).flatMap((w) => {
    const el = element(w.id);
    return el ? [{ el, dx: w.id === footer.id ? 0 : el.offsetLeft - left, dy: el.offsetTop - top, width: el.offsetWidth, height: el.offsetHeight }] : [];
  });
  update = () => {
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width / canvas.offsetWidth || 1;
    const view = canvas.closest<HTMLElement>("#app-body")?.getBoundingClientRect().bottom ?? window.innerHeight;
    const bottom = Math.min(canvas.offsetHeight, (Math.min(view, window.innerHeight) - rect.top) / scale);
    for (const m of members) {
      Object.assign(m.el.style, { left: `${m.dx}px`, top: `${bottom - height + m.dy}px`, width: `${m.el === host ? canvas.offsetWidth : m.width}px`, height: `${m.height}px`, right: "auto", bottom: "auto", zIndex: m.el === host ? "5" : "6" });
    }
  };
  if (!listening) {
    listening = true;
    const refresh = () => requestAnimationFrame(() => update?.());
    document.addEventListener("scroll", refresh, true);
    window.addEventListener("resize", refresh);
  }
  requestAnimationFrame(() => update?.());
}
