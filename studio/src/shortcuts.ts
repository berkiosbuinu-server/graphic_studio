/** Raccourcis clavier du Studio : blocage de ceux du navigateur, presse-papiers de composants, zoom molette, aide. */
interface Item { id: string; name: string; x: number; y: number; width: number; height: number; hostId?: string; locked?: boolean; style: object }

type Keys = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

export function isBrowserShortcut(e: Keys, typing: boolean): boolean {
  const key = e.key.toLowerCase();
  if (["f1", "f3", "f5", "f7", "browserback", "browserforward"].includes(key)) return true;
  if (e.altKey && !e.ctrlKey && (key === "arrowleft" || key === "arrowright" || key === "home")) return true;
  if (!(e.ctrlKey || e.metaKey)) return false;
  if (e.shiftKey && (key === "i" || key === "j")) return false; // outils de développement
  if (key === "a") return !typing;
  return ["s", "p", "o", "f", "g", "h", "j", "k", "l", "u", "e", "d", "r", "b", "+", "-", "=", "0", "1", "[", "]", "/", "enter", "f5"].includes(key);
}

/** Copies indépendantes, avec de nouveaux identifiants ; les liens d'hébergement internes sont conservés. */
export function cloneItems<T extends Item>(items: readonly T[], existing: readonly T[], offset: number,
  bounds: { width: number; height: number }, newId: () => string, uniqueName: (name: string, all: T[]) => string): T[] {
  const ids = new Map(items.map((w) => [w.id, newId()]));
  const all = [...existing];
  return items.map((w) => {
    const copy = structuredClone(w) as T;
    copy.id = ids.get(w.id)!;
    copy.name = uniqueName(w.name, all);
    copy.locked = false;
    if (copy.hostId) copy.hostId = ids.get(copy.hostId) ?? copy.hostId;
    copy.x = Math.max(0, Math.min(w.x + offset, bounds.width - w.width));
    copy.y = Math.max(0, Math.min(w.y + offset, bounds.height - w.height));
    all.push(copy);
    return copy;
  });
}

const HELP: [string, string][] = [
  ["Ctrl + A", "Tout sélectionner"], ["Ctrl + C / X / V", "Copier / couper / coller"], ["Ctrl + D", "Dupliquer"],
  ["Suppr / Retour arrière", "Supprimer"], ["Flèches (+ Maj)", "Déplacer de 1 px (10 px)"], ["Tab / Maj + Tab", "Composant suivant / précédent"],
  ["Ctrl + ] / [", "Avancer / reculer d’un calque (+ Maj : tout devant / derrière)"], ["Ctrl + L", "Verrouiller / déverrouiller"],
  ["Échap", "Désélectionner ou quitter l’aperçu"], ["Ctrl + Z / Y", "Annuler / rétablir"], ["Ctrl + S / N / O", "Enregistrer / nouveau / ouvrir"],
  ["Ctrl + molette, Ctrl + + / -", "Zoomer la conception"], ["Ctrl + 0 / 1", "Ajuster / 100 %"], ["Ctrl + Entrée, F5", "Aperçu"],
  ["Ctrl + B", "Afficher / masquer la palette"], ["F1 ou Ctrl + /", "Cette aide"],
];

export function toggleShortcutHelp(): void {
  const open = document.getElementById("shortcut-help");
  if (open) { open.remove(); return; }
  const box = document.createElement("div");
  box.id = "shortcut-help";
  box.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;";
  box.innerHTML = `<div role="dialog" aria-label="Raccourcis clavier" style="background:#fff;color:#0f172a;border-radius:12px;padding:20px 24px;max-height:85vh;overflow:auto;font-size:13px"><h3 style="margin:0 0 12px">Raccourcis clavier</h3><table style="border-spacing:14px 6px">${HELP.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join("")}</table><small>Cliquez ou appuyez sur Échap pour fermer.</small></div>`;
  box.addEventListener("click", () => box.remove());
  document.body.append(box);
}

/** `zoomAt` reçoit le facteur et la position du pointeur ; il n'est appelé qu'au-dessus de la zone de conception. */
export function installBrowserGuard(zoomAt: (factor: number, x: number, y: number) => void): void {
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    const typing = Boolean(t.closest?.("input, textarea, select, [contenteditable='true']"));
    if (isBrowserShortcut(e, typing)) e.preventDefault();
    if (e.key === "Escape" && document.getElementById("shortcut-help")) { e.stopImmediatePropagation(); toggleShortcutHelp(); }
  }, true);
  window.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); // jamais de zoom de la page entière
    if ((e.target as HTMLElement).closest?.("#canvas-wrap")) zoomAt(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002), e.clientX, e.clientY);
  }, { capture: true, passive: false });
}
