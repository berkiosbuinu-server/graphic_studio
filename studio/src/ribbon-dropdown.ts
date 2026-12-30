// Chaque onglet de l'ancien ruban ouvre un menu déroulant (mêmes boutons, mêmes actions).
import "./ribbon-dropdown.css";

export function initRibbonDropdown(): void {
  const ribbon = document.getElementById("ribbon");
  const body = ribbon?.querySelector<HTMLElement>(".ribbon-body");
  if (!ribbon || !body) return;
  const tabs = [...ribbon.querySelectorAll<HTMLButtonElement>(".ribbon-tab[data-ribbon]")];
  let open: HTMLButtonElement | null = null;

  const close = () => {
    open?.setAttribute("aria-expanded", "false");
    open = null;
    document.body.classList.remove("rb-open");
  };
  const show = (tab: HTMLButtonElement) => {
    close();
    open = tab;
    tab.setAttribute("aria-expanded", "true");
    document.body.classList.add("rb-open");
    const r = tab.getBoundingClientRect();
    body.style.top = `${r.bottom + 2}px`;
    body.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - body.offsetWidth - 8))}px`;
    body.style.maxHeight = `${window.innerHeight - r.bottom - 12}px`;
  };

  tabs.forEach((tab) => {
    tab.setAttribute("aria-haspopup", "menu");
    tab.setAttribute("aria-expanded", "false");
    tab.addEventListener("click", (e) => { if (!e.isTrusted) return; if (open === tab) close(); else show(tab); });
    // Comme une barre de menus : une fois un menu ouvert, le survol passe au voisin.
    tab.addEventListener("mouseenter", () => { if (open && open !== tab) { tab.click(); show(tab); } });
  });

  document.addEventListener("click", (e) => {
    if (!open) return;
    const target = e.target as HTMLElement;
    if (tabs.some((t) => t.contains(target))) return;
    const command = target.closest("button");
    // Le menu reste ouvert pour les listes et champs ; il se ferme après une commande ou un clic à l'extérieur.
    if (!body.contains(target) || (command && !command.hasAttribute("aria-haspopup"))) close();
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { open.focus(); close(); } });
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);
}
