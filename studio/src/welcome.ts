// Accueil du Studio (style « Welcome » d'Android Studio) :
//  · à gauche, une barre latérale avec les modes de programmation et le compte ;
//  · à droite, les actions (nouveau, ouvrir, importer…) et les projets récents.
// Il s'affiche obligatoirement à chaque démarrage du Studio (redémarrage, rechargement, retour de session…).
import { PLAN_CATALOG, initials, planOf, type AccountUser } from "./account.ts";
import { esc, icon, relativeTime } from "./ui-kit.ts";

export type StartMode = "excel" | "standalone" | "client-server" | "website" | "mobile";
export type WelcomeAction = "new" | "recent" | "open-folder" | "import" | "import-excel" | "code" | "account" | "continue";

export interface RecentProject { id: string; name: string; updatedAt: string; widgets: number; interfaces: number }

export interface WelcomeHooks {
  version: string;
  start(mode: StartMode): void;
  action(action: WelcomeAction): void;
  openRecent(id: string): void;
  recents(): RecentProject[];
  account(): AccountUser | null;
}

let root: HTMLElement | null = null;
let hooks: WelcomeHooks;
let query = "";

export function initWelcome(h: WelcomeHooks) {
  hooks = h;
  if (root) return;
  root = document.createElement("section");
  root.id = "welcome-screen";
  root.className = "hm-page";
  root.setAttribute("aria-label", "Accueil BERKIOS GRAPHIC");
  root.innerHTML = `<aside class="hm-side" aria-label="Modes de programmation">
      <div class="hm-brand"><span class="hm-logo">B</span><span><b>BERKIOS GRAPHIC STUDIO</b><small><span class="hm-brand-year">2027</span><span class="hm-brand-version">Édition annuelle · v${esc(h.version)}</span></small></span></div>
      <p class="hm-side-label">Modes de programmation</p>
      <nav class="hm-modes" aria-label="Type d’application">
        <button type="button" class="hm-mode" data-start="excel" title="Liez des cellules, lisez et écrivez dans le classeur, et appelez aussi des API REST."><span class="hm-mode-icon excel">${icon("grid", 22)}</span><span class="hm-mode-text"><small>Mode Excel</small><strong>Application avec Excel</strong></span>${icon("arrow", 15)}</button>
        <button type="button" class="hm-mode" data-start="standalone" title="Une application indépendante, connectée aux API, pour Windows, macOS, Linux, Android et iOS."><span class="hm-mode-icon standalone">${icon("layers", 22)}</span><span class="hm-mode-text"><small>Mode autonome</small><strong>Application multiplateformes</strong></span>${icon("arrow", 15)}</button>
        <button type="button" class="hm-mode" data-start="mobile" title="Téléphone et tablette, Wear OS, télévision, Car et XR uniquement."><span class="hm-mode-icon mobile">${icon("layers", 22)}</span><span class="hm-mode-text"><b>Application mobile</b></span></button>
        <button type="button" class="hm-mode" data-start="client-server" title="Un client multiplateforme relié à un serveur qui héberge vos données et vos API REST."><span class="hm-mode-icon server">${icon("server", 22)}</span><span class="hm-mode-text"><small>Mode client-serveur</small><strong>Application client-serveur</strong></span>${icon("arrow", 15)}</button>
        <button type="button" class="hm-mode" data-start="website" title="Un site web statique (HTML) : une page par interface, indexable, à déposer sur n’importe quel hébergement."><span class="hm-mode-icon website">${icon("cloud", 22)}</span><span class="hm-mode-text"><small>Mode site web</small><strong>Créer un site web</strong></span>${icon("arrow", 15)}</button>
        <button type="button" class="hm-mode" data-hm="code" title="Créez des outils CLI avec BERKIOS CODE ou Core et prévisualisez vos interfaces dans un navigateur."><span class="hm-mode-icon code">${icon("terminal", 22)}</span><span class="hm-mode-text"><small>BERKIOS Core / Code</small><strong>Ligne de commande</strong></span>${icon("external", 15)}</button>
      </nav>
      <div class="hm-side-foot">
        <section class="hm-settings" aria-label="Paramètres">
          <button type="button" class="hm-settings-toggle" id="hm-settings-toggle" aria-expanded="true" aria-controls="hm-settings-panel"><span class="hm-settings-ico">${icon("settings", 18)}</span><span class="hm-settings-title">Paramètres</span><span class="hm-settings-chev">${icon("arrow", 14)}</span></button>
          <div class="hm-settings-panel" id="hm-settings-panel">
            <p class="hm-set-label">Profil</p>
            <button type="button" class="hm-account" data-hm="account" id="hm-account"></button>
            <p class="hm-set-label">Thème</p>
            <div class="hm-set-slot" data-slot="theme"></div>
            <p class="hm-set-label">Langue</p>
            <div class="hm-set-slot" data-slot="language"></div>
          </div>
        </section>
      </div>
    </aside>
    <div class="hm-content">
      <main class="hm-main">
        <header class="hm-head">
          <h1>Bienvenue dans <em>BERKIOS GRAPHIC STUDIO</em> <span class="hm-year">2027</span></h1>
          <p id="hm-greeting">Votre environnement de création d’applications, de composants et de solutions multiplateformes.</p>
        </header>
        <section class="hm-quick" aria-label="Actions rapides">
          <button type="button" data-hm="new">${icon("plus", 20)}<span><b>Nouveau projet vierge</b><small>Commencer avec un canevas vide</small></span></button>
          <button type="button" data-start="website">${icon("cloud", 20)}<span><b>Créer un site web</b><small>Site HTML statique, une page par interface</small></span></button>
          <button type="button" data-hm="recent">${icon("list", 20)}<span><b>Ouvrir un projet</b><small>Parcourir mes projets enregistrés</small></span></button>
          <button type="button" data-hm="open-folder">${icon("folder", 20)}<span><b>Ouvrir un dossier</b><small>Un fichier par interface et par module</small></span></button>
          <button type="button" data-hm="import">${icon("upload", 20)}<span><b>Importer un projet</b><small>Fichier .berkios, .json ou dossier .zip</small></span></button>
          <button type="button" data-hm="import-excel">${icon("sheet", 20)}<span><b>Importer un projet Excel</b><small>Projet destiné à Excel</small></span></button>
        </section>
        <section class="hm-recents" aria-label="Projets récents">
          <div class="hm-section-head"><h2>${icon("clock", 16)} Projets récents</h2><input id="hm-search" class="hm-search" type="search" placeholder="Rechercher un projet…" aria-label="Rechercher un projet récent" autocomplete="off"></div>
          <div id="hm-recent-list" class="hm-recent-list"></div>
        </section>
      </main>
      <footer class="hm-foot"><span>${icon("shield", 15)} Compte BERKIOS requis · travail local hors ligne après la première connexion</span><button type="button" data-hm="continue">Continuer vers l’éditeur ${icon("arrow", 15)}</button></footer>
    </div>`;
  document.body.appendChild(root);
  // Thème et langue du Studio : les vrais sélecteurs (créés avec l'éditeur) vivent ici, dans « Paramètres ».
  for (const [slot, id] of [["theme", "studio-theme-select"], ["language", "studio-language-select"]] as const) {
    const select = document.getElementById(id);
    const target = root.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
    if (select && target) { target.appendChild(select); document.querySelector(`label[for="${id}"]`)?.remove(); }
  }
  const toggle = root.querySelector<HTMLButtonElement>("#hm-settings-toggle")!;
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    root!.querySelector<HTMLElement>("#hm-settings-panel")!.hidden = !open;
  });
  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const start = target.closest<HTMLElement>("[data-start]")?.dataset.start;
    if (start === "excel" || start === "standalone" || start === "client-server" || start === "website" || start === "mobile") { hooks.start(start); return; }
    const open = target.closest<HTMLElement>("[data-open-recent]")?.dataset.openRecent;
    if (open) { hooks.openRecent(open); return; }
    const action = target.closest<HTMLElement>("[data-hm]")?.dataset.hm as WelcomeAction | undefined;
    if (action) hooks.action(action);
  });
  root.querySelector<HTMLInputElement>("#hm-search")!.addEventListener("input", (event) => {
    query = (event.target as HTMLInputElement).value;
    renderRecents();
  });
  renderWelcome();
}

function renderRecents() {
  if (!root) return;
  const all = hooks.recents();
  const needle = query.trim().toLocaleLowerCase();
  const list = needle ? all.filter((r) => r.name.toLocaleLowerCase().includes(needle)) : all;
  const search = root.querySelector<HTMLElement>("#hm-search")!;
  search.hidden = all.length < 4 && !needle;
  const box = root.querySelector<HTMLElement>("#hm-recent-list")!;
  if (!list.length) {
    box.innerHTML = `<div class="hm-empty">${icon("folder", 28)}<b>${needle ? "Aucun projet ne correspond à cette recherche." : "Aucun projet récent pour le moment."}</b><span>${needle ? "Essayez un autre nom." : "Choisissez un mode de programmation à gauche pour créer votre premier projet."}</span></div>`;
    return;
  }
  box.innerHTML = list.map((r) => `<button type="button" class="hm-recent" data-open-recent="${esc(r.id)}"><span class="hm-recent-icon">${icon("folder", 20)}</span><span class="hm-recent-body"><b>${esc(r.name)}</b><small>${r.widgets} composant${r.widgets > 1 ? "s" : ""}${r.interfaces > 1 ? ` · ${r.interfaces} interfaces` : ""}</small></span><span class="hm-recent-time">${esc(relativeTime(r.updatedAt))}</span></button>`).join("");
}

export function renderWelcome() {
  if (!root) return;
  const user = hooks.account();
  const chip = root.querySelector<HTMLElement>("#hm-account")!;
  if (user) {
    const plan = planOf(user);
    chip.className = "hm-account signed";
    chip.setAttribute("aria-label", `Profil de ${user.email}`);
    chip.innerHTML = `<span class="hm-avatar" aria-hidden="true">${esc(initials(user))}</span><span class="hm-account-text"><b>${esc(user.email)}</b><small>Offre ${esc(PLAN_CATALOG[plan].label)}</small></span>`;
  } else {
    chip.className = "hm-account guest";
    chip.setAttribute("aria-label", "Se connecter");
    chip.innerHTML = `${icon("user", 18)}<span class="hm-account-text"><b>Se connecter</b></span>`;
  }
  const greeting = root.querySelector<HTMLElement>("#hm-greeting")!;
  greeting.textContent = user
    ? `Bon retour, ${user.email.split("@")[0]}. Choisissez un mode de programmation pour créer une application, ou reprenez un projet récent.`
    : "Choisissez un mode de programmation pour créer une application, ou reprenez un projet récent.";
  const plan = planOf(user);
  for (const mode of ["excel", "website"]) {
    const locked = !user || (plan !== "pro" && plan !== "premium");
    root.querySelectorAll<HTMLElement>(`[data-start="${mode}"]`).forEach((button) => {
      button.classList.toggle("hm-locked", locked);
      button.setAttribute("aria-label", locked ? `${mode === "excel" ? "Mode Excel" : "Création de sites Web"} réservé aux offres Pro et Premium` : mode);
      const text = button.querySelector<HTMLElement>(".hm-mode-text");
      if (text) {
        const old = text.querySelector<HTMLElement>(".hm-lock-note"); old?.remove();
        if (locked) { const note = document.createElement("small"); note.className = "hm-lock-note"; note.textContent = "Pro / Premium"; text.appendChild(note); }
      }
    });
  }
  renderRecents();
}

export function setWelcomeVisible(visible: boolean) {
  if (!root) return;
  root.hidden = !visible;
  document.body.classList.toggle("hm-open", visible);
  if (visible) renderWelcome();
}
export function isWelcomeVisible(): boolean { return !!root && !root.hidden; }
