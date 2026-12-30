// Fenêtre « Publier sur BERKIOS Store ». La clé éditeur reste en mémoire : elle n'est jamais enregistrée.
type Reply = { ok: boolean; status: number; data: Record<string, any> };
export interface StorePublishOptions {
  folder: string;
  projectName: string;
  bridgePost: (route: string, body: unknown) => Promise<Reply>;
  ensureBridgeToken: () => Promise<boolean>;
  toast: (message: string, kind?: "info" | "error" | "success" | "warning", duration?: number) => void;
}

const CATEGORIES: Array<[string, string]> = [["Business", "Entreprise"], ["Education", "Éducation"], ["Finance", "Finance"], ["Health", "Santé"], ["Productivity", "Productivité"], ["Utilities", "Utilitaires"], ["Development", "Développement"], ["Graphics", "Graphisme"], ["Communication", "Communication"], ["Games", "Jeux"], ["Other", "Autre"]];
const URL_KEY = "berkios.graphic.store.url.v1";
const LISTING_KEY = "berkios.graphic.store.listing.v1:";
let sessionKey = "";

const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const read = (key: string) => { try { return localStorage.getItem(key) || ""; } catch { return ""; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ } };

export function openStorePublishDialog(options: StorePublishOptions): void {
  document.querySelector("#store-dialog")?.remove();
  const modal = document.createElement("section");
  modal.id = "store-dialog"; modal.className = "bg-modal";
  modal.innerHTML = `<div class="bg-modal-card build-card" role="dialog" aria-modal="true" aria-labelledby="st-title">
    <header><div><small>BERKIOS STORE</small><h2 id="st-title">Publier sur BERKIOS Store</h2><p>${esc(options.projectName)}</p></div><button type="button" data-st-close>✕</button></header>
    <div class="bd-folder"><label for="st-folder">Dossier de l’application générée</label>
      <div class="bd-folder-row"><input id="st-folder" type="text" spellcheck="false" value="${esc(options.folder)}"><button type="button" data-st-browse>Parcourir…</button></div>
      <small id="st-release">Choisissez le dossier qui contient le Setup.exe généré.</small></div>
    <div class="bd-folder"><label for="st-url">Adresse du Store</label><div class="bd-folder-row"><input id="st-url" type="url" spellcheck="false" placeholder="https://store.mon-domaine.com" value="${esc(read(URL_KEY))}"></div></div>
    <div class="bd-folder"><label for="st-key">Clé éditeur</label><div class="bd-folder-row"><input id="st-key" type="password" autocomplete="off" value="${esc(sessionKey)}"></div><small>Gardée jusqu’à la fermeture du Studio, jamais enregistrée.</small></div>
    <div class="bd-folder"><label for="st-name">Titre</label><div class="bd-folder-row"><input id="st-name" type="text" maxlength="100"></div></div>
    <div class="bd-folder"><label for="st-description">Description</label><textarea id="st-description" rows="4" maxlength="4000"></textarea></div>
    <div class="bd-folder"><label for="st-category">Catégorie</label><div class="bd-folder-row"><select id="st-category">${CATEGORIES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></div></div>
    <div class="bd-folder"><label for="st-tags">Mots-clés (facultatif, séparés par des virgules)</label><div class="bd-folder-row"><input id="st-tags" type="text"></div></div>
    <details class="bd-folder"><summary>Liens (facultatif)</summary>
      ${[["website", "Site web"], ["support_url", "Assistance"], ["privacy_url", "Confidentialité"], ["icon_url", "Icône"]].map(([id, label]) => `<div class="bd-folder-row"><input id="st-${id}" type="url" aria-label="${label}" placeholder="${label} : https://…"></div>`).join("")}</details>
    <div class="bd-result" id="st-result" hidden></div>
    <footer><button type="button" data-st-close>Fermer</button><button type="button" class="primary" data-st-go>Publier</button></footer>
  </div>`;
  document.body.appendChild(modal);

  const field = (id: string) => modal.querySelector<HTMLInputElement>(`#st-${id}`)!;
  const releaseInfo = modal.querySelector<HTMLElement>("#st-release")!;
  const go = modal.querySelector<HTMLButtonElement>("[data-st-go]")!;
  const LISTING_FIELDS = ["name", "description", "category", "tags", "website", "support_url", "privacy_url", "icon_url"];
  let appId = "";
  let running = false;

  const result = (ok: boolean, title: string, text: string) => {
    const box = modal.querySelector<HTMLElement>("#st-result")!;
    box.hidden = false; box.className = `bd-result ${ok ? "ok" : "ko"}`;
    box.innerHTML = `<b>${ok ? "✓" : "✕"} ${esc(title)}</b><p>${esc(text)}</p>`;
    box.scrollIntoView({ block: "nearest" });
  };

  // La fiche est mémorisée par application : une mise à jour à fiche identique reste en ligne.
  const restore = (name: string) => {
    let saved: Record<string, string> = {};
    try { saved = JSON.parse(read(LISTING_KEY + appId) || "{}"); } catch { /* fiche illisible : ignorée */ }
    for (const id of LISTING_FIELDS) field(id).value = saved[id] ?? (id === "name" ? name : id === "category" ? "Productivity" : "");
  };

  const inspect = async () => {
    const folder = field("folder").value.trim();
    appId = "";
    if (!folder) return;
    if (!(await options.ensureBridgeToken())) return;
    releaseInfo.textContent = "Lecture du dossier…";
    try {
      const known = await options.bridgePost("/api/validate-output", { path: folder, create: false });
      const reply = known.ok ? await options.bridgePost("/api/store/inspect", { folder: known.data.path }) : known;
      if (!reply.ok) { releaseInfo.textContent = reply.data.message || "Dossier invalide."; return; }
      appId = reply.data.appId;
      releaseInfo.textContent = `Sera publié : ${reply.data.name} ${reply.data.version} (${appId}, ${(reply.data.size / 1048576).toFixed(1)} Mo)`;
      restore(reply.data.name);
    } catch { releaseInfo.textContent = "Bridge injoignable : lancez start.bat puis réessayez."; }
  };

  const publish = async () => {
    if (running) return;
    if (!appId) await inspect();
    if (!appId) { result(false, "Publication impossible", releaseInfo.textContent || "Choisissez un dossier."); return; }
    const url = field("url").value.trim();
    sessionKey = field("key").value.trim();
    write(URL_KEY, url);
    write(LISTING_KEY + appId, JSON.stringify(Object.fromEntries(LISTING_FIELDS.map((id) => [id, field(id).value]))));
    running = true; go.disabled = true; go.textContent = "Envoi en cours…";
    try {
      const reply = await options.bridgePost("/api/store/publish", {
        folder: field("folder").value.trim(), url, apiKey: sessionKey,
        listing: { title: field("name").value, description: field("description").value, category: field("category").value, tags: field("tags").value.split(","), website: field("website").value, support_url: field("support_url").value, privacy_url: field("privacy_url").value, icon_url: field("icon_url").value },
      });
      if (!reply.ok) result(false, "Publication refusée", reply.data.message || `Bridge : HTTP ${reply.status}`);
      else {
        const online = reply.data.status === "approved";
        result(true, online ? "Publiée sur le Store" : "Envoyée, en attente d’approbation", online ? `Version ${reply.data.version} visible sur ${reply.data.storeUrl}` : `Elle apparaîtra sur ${reply.data.storeUrl} après validation par un modérateur.`);
        options.toast(online ? "✓ Application publiée sur BERKIOS Store." : "✓ Application envoyée au Store, en attente d’approbation.", "success", 8000);
      }
    } catch { result(false, "Publication impossible", "Bridge injoignable : lancez start.bat puis réessayez."); }
    running = false; go.disabled = false; go.textContent = "Publier";
  };

  const close = () => { if (!running) modal.remove(); };
  modal.addEventListener("click", async (event) => {
    const target = event.target as HTMLElement;
    if (target === modal || target.closest("[data-st-close]")) { close(); return; }
    if (target.closest("[data-st-go]")) { await publish(); return; }
    if (target.closest("[data-st-browse]")) {
      if (!(await options.ensureBridgeToken())) return;
      try {
        const reply = await options.bridgePost("/api/pick-folder", { initial: field("folder").value });
        if (reply.data.path) { field("folder").value = reply.data.path; await inspect(); }
        else if (!reply.data.cancelled) releaseInfo.textContent = reply.data.message || "Sélecteur indisponible : saisissez le chemin.";
      } catch { releaseInfo.textContent = "Bridge injoignable : lancez start.bat puis réessayez."; }
    }
  });
  field("folder").addEventListener("change", () => void inspect());
  modal.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.stopPropagation(); close(); } });
  restore(options.projectName);
  void inspect();
}
