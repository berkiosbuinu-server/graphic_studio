/**
 * Coque « Android Studio » du Studio BERKIOS GRAPHIC (v0.7.281).
 *
 * Réorganise l'interface existante SANS la reconstruire : les nœuds créés par main.ts (palettes, inspecteur,
 * ruban, boutons de zoom…) sont déplacés, jamais clonés, donc tous leurs gestionnaires continuent de fonctionner.
 *
 *  - Rails de fenêtres d'outils verticaux (gauche : Projet / Interfaces / Palette / Calques ; droite : Propriétés),
 *    une seule fenêtre d'outils par côté, comme « Project » ou « Attributes » dans Android Studio.
 *  - Barre d'outils de l'éditeur (mode, appareil simulé, zoom, aimantation, grille) au-dessus du canevas.
 *  - Menu déroulant du ruban (Exécuter, Émulateur, Design app) ; l'émulateur s'ouvre dans un panneau du bas, comme VS Code.
 *  - ≤ 1180 px : fenêtres d'outils en tiroirs ; ≤ 600 px : barre de navigation basse + feuilles du bas,
 *    ruban « à la demande » et menu ⋮ pour les réglages secondaires.
 *
 * Les seuils sont ceux de model/shell-layout.ts et de android-shell.css.
 */
import "./android-shell.css";
import "./ribbon-modern.css";
import "./ribbon-compact.css";
import { initEmulatorPanel, toggleEmulatorDock, isEmulatorDockOpen } from "../emulateur/ui/EmulatorPanel.ts";
import {
  LEFT_TOOLS, COMPACT_MAX_WIDTH, MEDIUM_MAX_WIDTH, SHORT_MAX_HEIGHT,
  isLeftTool, normalizeShellState, planToolClick, ribbonOnDemand, ribbonOpenAfterTabClick, toolForShortcut, windowClassFor,
  type ShellState,
} from "./model/shell-layout.ts";

const STORE_KEY = "berkios.graphic.shell.v1";

type ToolKey = "explorer" | "interfaces" | "library" | "layers" | "attributes" | "canvas" | "code" | "deploy";

const svg = (body: string, fill = "none") =>
  `<svg viewBox="0 0 20 20" width="20" height="20" fill="${fill}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const ICONS: Record<ToolKey | "run" | "more", string> = {
  explorer: svg('<path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h3.2l1.7 1.9H16a1.5 1.5 0 0 1 1.5 1.5v7.1A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"/>'),
  interfaces: svg('<rect x="5.5" y="2.5" width="9" height="15" rx="2"/><path d="M9 14.8h2"/>'),
  library: svg('<rect x="3" y="3" width="5.8" height="5.8" rx="1.3"/><rect x="11.2" y="3" width="5.8" height="5.8" rx="1.3"/><rect x="3" y="11.2" width="5.8" height="5.8" rx="1.3"/><rect x="11.2" y="11.2" width="5.8" height="5.8" rx="1.3"/>'),
  layers: svg('<path d="M10 3 2.5 7 10 11l7.5-4z"/><path d="m2.5 10.5 7.5 4 7.5-4"/><path d="m2.5 13.8 7.5 4 7.5-4" opacity=".55"/>'),
  attributes: svg('<path d="M3 6h8.2M14.8 6H17M3 14h2.2M8.8 14H17"/><circle cx="13" cy="6" r="1.8"/><circle cx="7" cy="14" r="1.8"/>'),
  canvas: svg('<rect x="3" y="3" width="14" height="14" rx="2.2"/><path d="M3 8h14M8 8v9"/>'),
  code: svg('<path d="m7.5 6-4 4 4 4M12.5 6l4 4-4 4"/>'),
  deploy: svg('<path d="M10 13V3.5M6.2 7.2 10 3.5l3.8 3.7M4 16.5h12"/>'),
  run: svg('<path d="M6.5 4.2v11.6L16 10z"/>', "currentColor"),
  more: svg('<circle cx="10" cy="4.5" r="1.2" fill="currentColor"/><circle cx="10" cy="10" r="1.2" fill="currentColor"/><circle cx="10" cy="15.5" r="1.2" fill="currentColor"/>'),
};

const q = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T | null => root.querySelector<T>(sel);
const qa = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(sel)];
const html = (markup: string): HTMLElement => {
  const tpl = document.createElement("template");
  tpl.innerHTML = markup.trim();
  return tpl.content.firstElementChild as HTMLElement;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function loadState(): ShellState {
  try { return normalizeShellState(JSON.parse(localStorage.getItem(STORE_KEY) || "null")); }
  catch { return normalizeShellState(null); }
}
let state: ShellState = loadState();
function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ } }

const body = document.body;
const sidebarOpen = () => !body.classList.contains("sidebar-collapsed");
const inspectorOpen = () => !body.classList.contains("inspector-collapsed");
/** Les boutons d'origine de main.ts font foi : on les actionne au lieu de dupliquer leur logique. */
const press = (sel: string) => q<HTMLElement>(sel)?.click();

// ───────────────────────── Actions ─────────────────────────

function sync() {
  const left = state.left;
  body.dataset.asLeft = left;
  const sb = sidebarOpen();
  const ins = inspectorOpen();
  for (const btn of qa("[data-as-tool]")) {
    const key = btn.dataset.asTool as ToolKey;
    let on = false;
    if (isLeftTool(key)) on = sb && left === key;
    else if (key === "attributes") on = ins;
    else if (key === "canvas") on = !sb && !ins;
    btn.classList.toggle("active", on);
    if (key === "code" || key === "deploy") btn.removeAttribute("aria-pressed");
    else btn.setAttribute("aria-pressed", String(on));
  }
  // Boutons « Palettes » du ruban (onglet Affichage) : ils reflètent l'outil réellement affiché.
  for (const btn of qa("[data-ui]")) {
    const key = btn.dataset.ui;
    if (!isLeftTool(key) || btn.closest(".as-rail, .as-bottom-nav, .as-sheet-head")) continue;
    const want = sb && left === key;
    if (btn.classList.contains("on") !== want) btn.classList.toggle("on", want);
    btn.setAttribute("aria-pressed", String(want));
  }
}

function closeLeft() { if (sidebarOpen()) press("#btn-sidebar"); }
function closeRight() { if (inspectorOpen()) press("#btn-inspector"); }
function closeAll() { closeLeft(); closeRight(); }

function onTool(key: ToolKey) {
  if (key === "attributes") { press("#btn-inspector"); return; }
  if (key === "canvas") { closeAll(); return; }
  if (key === "code") { press("#berkios-code-open"); return; }
  if (key === "deploy") { press('[data-ribbon="deploy"]'); return; }
  const plan = planToolClick({ active: state.left, open: sidebarOpen() }, key);
  state = { left: plan.active };
  saveState();
  if (plan.toggleWindow) press("#btn-sidebar");
  sync();
}

// ───────────────────────── Construction ─────────────────────────

function railButton(key: ToolKey, label: string, title: string, extra = ""): string {
  return `<button type="button" class="as-rail-btn ${extra}" data-as-tool="${key}" aria-pressed="false" title="${esc(title)}"><span class="as-ico">${ICONS[key as keyof typeof ICONS]}</span><span class="as-lbl">${esc(label)}</span></button>`;
}

function buildRails(workspace: HTMLElement) {
  const left = html(`<nav class="as-rail as-rail-left" aria-label="Fenêtres d’outils">
    <div class="as-rail-group">
      ${LEFT_TOOLS.map((t) => railButton(t.key, t.label, `${t.title} (Alt+${t.shortcut})`)).join("")}
      ${railButton("attributes", "Propriétés", "Propriétés du composant (Alt+5)", "as-medium-only")}
    </div>
    <div class="as-rail-group as-rail-bottom">
      ${railButton("code", "Code", "Éditeur de code BERKIOS")}
      ${railButton("deploy", "Déployer", "Déploiements et génération")}
    </div>
  </nav>`);
  const right = html(`<nav class="as-rail as-rail-right" aria-label="Fenêtres d’outils (droite)">
    <div class="as-rail-group">${railButton("attributes", "Propriétés", "Propriétés du composant (Alt+5)")}</div>
  </nav>`);
  workspace.prepend(left);
  workspace.append(right);
}

const NAV_ITEMS: ReadonlyArray<[ToolKey, string]> = [
  ["interfaces", "Interfaces"], ["library", "Palette"], ["canvas", "Canevas"], ["layers", "Calques"], ["attributes", "Propriétés"],
];

function buildBottomNav(workspace: HTMLElement) {
  const nav = html(`<nav class="as-bottom-nav" aria-label="Navigation principale">
    ${NAV_ITEMS.map(([key, label]) => `<button type="button" class="as-nav-btn" data-as-tool="${key}" aria-pressed="false"><span class="as-nav-pill">${ICONS[key]}</span><span class="as-nav-lbl">${esc(label)}</span></button>`).join("")}
  </nav>`);
  workspace.append(nav);
}

function buildSheetHeads(sidebar: HTMLElement, inspector: HTMLElement) {
  sidebar.prepend(html(`<div class="as-sheet-head">
    <div class="as-grip" role="separator" aria-label="Glisser vers le bas pour fermer" data-as-grip="left"></div>
    <div class="as-sheet-tabs" role="tablist" aria-label="Fenêtres d’outils">
      ${LEFT_TOOLS.map((t) => `<button type="button" role="tab" class="as-sheet-tab" data-as-tool="${t.key}" aria-pressed="false">${esc(t.label)}</button>`).join("")}
    </div>
  </div>`));
  inspector.prepend(html(`<div class="as-sheet-head as-sheet-head-lite"><div class="as-grip" role="separator" aria-label="Glisser vers le bas pour fermer" data-as-grip="right"></div></div>`));
}

/** En-têtes de fenêtres d'outils : bouton « masquer » comme dans Android Studio. */
function decorateToolWindowHeaders(sidebar: HTMLElement) {
  for (const head of qa(".palette-head", sidebar)) {
    if (head.querySelector(".as-tw-hide")) continue;
    head.append(html(`<button type="button" class="as-tw-hide" title="Masquer la fenêtre d’outils" aria-label="Masquer la fenêtre d’outils">—</button>`));
  }
}

/** Barre d'outils de l'éditeur : on DÉPLACE les contrôles du ruban (Affichage) pour garder leurs gestionnaires. */
function buildEditorToolbar(editor: HTMLElement) {
  const canvasWrap = q("#canvas-wrap", editor);
  if (!canvasWrap) return;
  const toolbar = html(`<div class="as-editor-toolbar" id="as-editor-toolbar" role="toolbar" aria-label="Barre d’outils de l’éditeur"></div>`);
  const groups: Array<{ cls: string; nodes: Array<HTMLElement | null> }> = [
    { cls: "as-tb-mode", nodes: [q(".view-switch"), q("#device-select")] },
    { cls: "as-tb-zoom", nodes: [q("#zoom-label")?.closest<HTMLElement>(".btn-group") ?? null] },
    { cls: "as-tb-aids", nodes: [q('.rb-btn[data-tool="snap"]'), q('.rb-btn[data-tool="grid"]')] },
  ];
  const emptied = new Set<HTMLElement>();
  for (const group of groups) {
    const wrap = html(`<div class="as-tb-group ${group.cls}"></div>`);
    for (const node of group.nodes) {
      if (!node) continue;
      const origin = node.closest<HTMLElement>(".rb-group");
      wrap.append(node);
      if (origin) emptied.add(origin);
    }
    if (wrap.childElementCount) toolbar.append(wrap);
  }
  // bouton Code, utile quand le rail est remplacé par la navigation basse (téléphone)
  toolbar.append(html(`<div class="as-tb-group as-tb-code"><button type="button" class="as-tb-btn" data-as-tool="code" title="Éditeur de code BERKIOS"><span class="as-ico">${ICONS.code}</span>Code</button></div>`));
  canvasWrap.before(toolbar);
  // les groupes du ruban vidés par le déplacement disparaissent
  for (const origin of emptied) {
    const items = q(".rb-items", origin);
    if (!items || items.childElementCount === 0) origin.remove();
  }
}

// ───────────────────────── Barre de titre : menu ⋮ (téléphone) ─────────────────────────

interface OverflowSlot { el: HTMLElement; marker: Comment }
let overflowSlots: OverflowSlot[] = [];
let overflowPanel: HTMLElement | null = null;
let overflowActive = false;

function buildTitlebar(titlebar: HTMLElement) {
  initEmulatorPanel();
  initRibbonMenu();

  const more = html(`<button id="as-more" type="button" class="as-more" title="Plus d’options" aria-label="Plus d’options" aria-haspopup="true" aria-expanded="false">${ICONS.more}</button>`);
  overflowPanel = html(`<div class="as-overflow-panel" id="as-overflow-panel" role="menu" aria-label="Options"></div>`);
  titlebar.append(more, overflowPanel);
  more.addEventListener("click", (e) => {
    e.stopPropagation();
    setMenuOpen(!titlebar.classList.contains("as-menu-open"));
  });
  document.addEventListener("click", (e) => {
    if (!titlebar.classList.contains("as-menu-open")) return;
    if ((e.target as HTMLElement).closest("#as-overflow-panel, #as-more")) return;
    setMenuOpen(false);
  });

  const wanted: Array<HTMLElement | null> = [
    q("#btn-profile", titlebar), q('label[for="studio-language-select"]', titlebar), q('label[for="studio-theme-select"]', titlebar),
  ];
  overflowSlots = wanted.filter((el): el is HTMLElement => !!el).map((el) => {
    const marker = document.createComment("as-slot");
    el.before(marker);
    return { el, marker };
  });
}

// ───────────────────────── Ruban : menu déroulant Exécuter / Émulateur / Design app ─────────────────────────

function initRibbonMenu() {
  const wrap = q("#rb-menu");
  const pop = q("#rb-menu-pop");
  const toggle = q("#rb-menu-toggle");
  if (!wrap || !pop || !toggle) return;
  const items = () => qa<HTMLButtonElement>('[role="menuitem"]', pop);
  const runApp = () => (q('[data-mode="app"]') ?? q('[data-mode="preview"]'))?.click();

  const place = () => {
    const r = wrap.getBoundingClientRect();
    pop.style.top = `${Math.round(r.bottom + 6)}px`;
    const w = pop.offsetWidth || 316;
    const rtl = document.documentElement.dir === "rtl";
    const left = rtl ? r.right - w : r.left;
    pop.style.left = `${Math.round(Math.min(Math.max(6, left), Math.max(6, window.innerWidth - w - 6)))}px`;
    pop.style.right = "auto";
  };
  const setOpen = (open: boolean, focusFirst = false) => {
    if (open === !pop.hidden) return;
    pop.hidden = !open;
    wrap.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) { place(); if (focusFirst) items()[0]?.focus(); }
  };
  const syncEmulatorItem = () => {
    const on = isEmulatorDockOpen();
    const item = q("#rb-menu-emulator");
    item?.classList.toggle("is-on", on);
    item?.setAttribute("aria-checked", String(on));
  };

  toggle.addEventListener("click", (e) => { e.stopPropagation(); setOpen(!!pop.hidden, (e as MouseEvent).detail === 0); });
  q("#rb-menu-main")?.addEventListener("click", () => { setOpen(false); runApp(); });
  q("#rb-menu-run")?.addEventListener("click", () => { setOpen(false); runApp(); });
  q("#rb-menu-emulator")?.addEventListener("click", () => { setOpen(false); toggleEmulatorDock(); });
  q("#btn-app-design")?.addEventListener("click", () => setOpen(false)); // main.ts ouvre la boîte de dialogue
  window.addEventListener("berkios:emulator-dock", syncEmulatorItem);

  document.addEventListener("click", (e) => { if (!pop.hidden && !(e.target as HTMLElement).closest("#rb-menu")) setOpen(false); });
  window.addEventListener("resize", () => setOpen(false));
  wrap.addEventListener("keydown", (e) => {
    const key = (e as KeyboardEvent).key;
    if (key === "Escape" && !pop.hidden) { e.stopPropagation(); setOpen(false); toggle.focus(); return; }
    if (key === "ArrowDown" && pop.hidden && (e.target as HTMLElement).closest("#rb-menu-toggle, #rb-menu-main")) { e.preventDefault(); setOpen(true, true); return; }
    if (pop.hidden || !["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
    e.preventDefault();
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = key === "Home" ? 0 : key === "End" ? list.length - 1 : (at + (key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
    list[next]?.focus();
  });
  syncEmulatorItem();
}

function setMenuOpen(open: boolean) {
  const titlebar = q(".titlebar");
  if (!titlebar) return;
  titlebar.classList.toggle("as-menu-open", open);
  q("#as-more")?.setAttribute("aria-expanded", String(open));
}

/** Téléphone : les réglages secondaires vivent dans le menu ⋮ ; ailleurs ils reprennent leur place d'origine. */
function setOverflowMode(on: boolean) {
  if (on === overflowActive || !overflowPanel) return;
  overflowActive = on;
  for (const slot of overflowSlots) {
    if (on) overflowPanel.append(slot.el);
    else if (slot.marker.parentNode) slot.marker.after(slot.el);
  }
  if (!on) setMenuOpen(false);
}

// ───────────────────────── Réactivité ─────────────────────────

const mqCompact = window.matchMedia(`(max-width: ${COMPACT_MAX_WIDTH}px)`);
const mqMedium = window.matchMedia(`(max-width: ${MEDIUM_MAX_WIDTH}px)`);
const mqShort = window.matchMedia(`(max-height: ${SHORT_MAX_HEIGHT}px)`);

function applyWindowClass() {
  const cls = windowClassFor(window.innerWidth);
  body.dataset.asClass = cls;
  const demand = ribbonOnDemand(window.innerWidth, window.innerHeight);
  body.classList.toggle("as-ribbon-demand", demand);
  if (!demand) body.classList.remove("as-ribbon-open");
  setOverflowMode(cls === "compact");
  sync();
}

function initRibbonOnDemand() {
  // Capture : on lit l'état AVANT que le gestionnaire de main.ts ne change d'onglet actif.
  document.addEventListener("click", (e) => {
    if (!body.classList.contains("as-ribbon-demand")) return;
    const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-ribbon]");
    if (!tab) return;
    const id = tab.dataset.ribbon || "";
    const next = ribbonOpenAfterTabClick({ open: body.classList.contains("as-ribbon-open"), activeTab: tab.classList.contains("active") ? id : "" }, id);
    body.classList.toggle("as-ribbon-open", next);
  }, true);
  // Toucher en dehors du ruban ouvert le referme.
  document.addEventListener("click", (e) => {
    if (!body.classList.contains("as-ribbon-demand") || !body.classList.contains("as-ribbon-open")) return;
    if ((e.target as HTMLElement).closest(".ribbon, .dlg-layer, #backstage")) return;
    body.classList.remove("as-ribbon-open");
  });
  // Après une commande du ruban, il se replie pour rendre le canevas.
  document.addEventListener("click", (e) => {
    if (!body.classList.contains("as-ribbon-demand") || !body.classList.contains("as-ribbon-open")) return;
    const btn = (e.target as HTMLElement).closest<HTMLElement>(".ribbon-body .rb-btn");
    if (btn && !btn.classList.contains("toggle")) body.classList.remove("as-ribbon-open");
  });
}

/** Glisser la poignée vers le bas ferme la feuille (téléphone). */
function initGrips() {
  for (const grip of qa("[data-as-grip]")) {
    const sheet = grip.closest<HTMLElement>(".sidebar, .inspector");
    if (!sheet) continue;
    let startY = 0;
    let dy = 0;
    let dragging = false;
    grip.addEventListener("pointerdown", (e) => {
      dragging = true; startY = e.clientY; dy = 0;
      grip.setPointerCapture(e.pointerId);
      sheet.style.transition = "none";
    });
    grip.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = "";
      sheet.style.transform = "";
      if (dy > 80) { if (grip.dataset.asGrip === "left") closeLeft(); else closeRight(); }
    };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  }
}

function typingInField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") return !["checkbox", "radio", "button", "range", "color", "submit"].includes((el as HTMLInputElement).type);
  return false;
}

function modalOpen(): boolean {
  return !!q("dialog[open]") || !!q("#dlg-layer:not([hidden])") || !!q("#backstage:not([hidden])");
}

function initShortcuts() {
  document.addEventListener("keydown", (e) => {
    if (modalOpen()) return;
    // Ctrl+Maj+F12 : masquer toutes les fenêtres d'outils (comme dans Android Studio)
    if (e.ctrlKey && e.shiftKey && e.key === "F12") { e.preventDefault(); closeAll(); return; }
    if (e.key === "Escape" && q(".titlebar")?.classList.contains("as-menu-open")) { setMenuOpen(false); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typingInField(e.target)) return;
    const m = /^Digit([1-5])$/.exec(e.code);
    if (!m) return;
    e.preventDefault();
    if (m[1] === "5") onTool("attributes");
    else { const tool = toolForShortcut(m[1]); if (tool) onTool(tool); }
  });
}

function initDelegates() {
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const toolBtn = target.closest<HTMLElement>("[data-as-tool]");
    if (toolBtn) { onTool(toolBtn.dataset.asTool as ToolKey); return; }
    if (target.closest(".as-tw-hide")) closeLeft();
  });
  // Les boutons « Palettes » du ruban et les titres de palettes (main.ts) basculaient des sections empilées.
  // Avec une seule fenêtre d'outils par côté, ils pilotent maintenant le rail.
  document.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-ui], [data-palette]");
    if (!t || t.closest(".as-rail, .as-bottom-nav, .as-sheet-head")) return;
    // Titre de palette (en-tête d'une fenêtre d'outils) : plus de section repliable, le clic est sans effet.
    if (t.dataset.palette && !t.dataset.ui) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    const key = t.dataset.ui;
    if (!isLeftTool(key)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    onTool(key);
  }, true);
}

/** Maintient les boutons « Palettes » du ruban synchronisés même quand main.ts réécrit leur état. */
function observeState() {
  new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ["class"] });
  const ribbonToggles = qa("[data-ui]").filter((b) => isLeftTool(b.dataset.ui));
  const obs = new MutationObserver(sync);
  for (const btn of ribbonToggles) obs.observe(btn, { attributes: true, attributeFilter: ["class"] });
}

// ───────────────────────── Démarrage ─────────────────────────

function init(): boolean {
  const workspace = q(".workspace");
  const sidebar = q("#sidebar");
  const inspector = q("aside.inspector");
  const editor = q("main.editor");
  const titlebar = q(".titlebar");
  if (!workspace || !sidebar || !inspector || !editor || !titlebar) return false;
  if (body.classList.contains("as-shell")) return true;

  body.classList.add("as-shell");
  buildRails(workspace);
  buildBottomNav(workspace);
  buildSheetHeads(sidebar, inspector);
  decorateToolWindowHeaders(sidebar);
  buildEditorToolbar(editor);
  buildTitlebar(titlebar);

  initDelegates();
  initShortcuts();
  initRibbonOnDemand();
  initGrips();
  observeState();

  for (const mq of [mqCompact, mqMedium, mqShort]) mq.addEventListener("change", applyWindowClass);
  window.addEventListener("orientationchange", applyWindowClass);
  applyWindowClass();
  return true;
}

function boot() {
  if (init()) return;
  // main.ts construit le DOM de manière synchrone ; ce filet couvre un chargement différé.
  const watcher = new MutationObserver(() => { if (init()) watcher.disconnect(); });
  watcher.observe(document.body, { childList: true, subtree: true });
  window.setTimeout(() => watcher.disconnect(), 15000);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
else boot();
