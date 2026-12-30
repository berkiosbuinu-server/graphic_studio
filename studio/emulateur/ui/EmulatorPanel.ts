import "./emulator.css";

const q = <T extends HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);
let sessionToken = "";
let sessionUrl = "";
let pollHandle = 0;
let qrReady: Promise<void> | null = null;

function projectSnapshot(): unknown {
  // Projet en cours d'édition (mémoire du Studio) ; l'autosave n'est qu'un repli.
  const live = (window as any).__berkiosCurrentProject;
  if (typeof live === "function") {
    try { const current = live(); if (current) return current; } catch { /* repli sur l'autosave */ }
  }
  const raw = localStorage.getItem("berkios.graphic.autosave.v1");
  if (!raw) throw new Error("Enregistre ou modifie d’abord ton projet dans le Studio.");
  return JSON.parse(raw);
}
async function loadQr(): Promise<void> {
  if ((window as any).QRCode) return;
  if (qrReady) return qrReady;
  qrReady = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Le générateur QR n’a pas pu être chargé. Le lien reste utilisable."));
    document.head.append(script);
  });
  return qrReady;
}
function renderQr() {
  const target = q<HTMLElement>("#bk-emulator-qr");
  if (!target) return;
  target.replaceChildren();
  void loadQr().then(() => {
    if (!sessionUrl || !target.isConnected) return;
    new (window as any).QRCode(target, { text: sessionUrl, width: 148, height: 148, correctLevel: (window as any).QRCode.CorrectLevel.M });
  }).catch(() => { target.textContent = "QR indisponible — utilise le lien ci-dessous."; });
}
async function updateProject() {
  if (!sessionToken) return;
  try {
    const response = await fetch(`/__berkios/emulator/session/${sessionToken}/update`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: projectSnapshot() })
    });
    if (!response.ok) throw new Error("Synchronisation impossible.");
    const data = await response.json();
    const status = q("#bk-emulator-sync");
    if (status) status.textContent = `Synchronisé · version ${data.version}`;
  } catch (error) {
    const status = q("#bk-emulator-sync");
    if (status) status.textContent = error instanceof Error ? error.message : "Erreur de synchronisation";
  }
}
function stopPolling() { if (pollHandle) window.clearInterval(pollHandle); pollHandle = 0; }
async function pollDevices() {
  if (!sessionToken) return;
  try {
    const response = await fetch(`/__berkios/emulator/session/${sessionToken}/devices`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    const devices = q<HTMLElement>("#bk-emulator-devices");
    if (devices) devices.innerHTML = data.devices.length
      ? data.devices.map((d: any) => `<div class="bk-device"><span class="bk-device-dot"></span><span>${String(d.name).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]!))}</span><small>Connecté</small></div>`).join("")
      : `<div class="bk-device-empty">En attente du premier appareil…</div>`;
  } catch { /* prochaine vérification */ }
}
const DOCK_HEIGHT_KEY = "berkios.graphic.emulatorDock.v1";
const MODE_KEY = "berkios.graphic.emulatorMode.v1";
type ConnectionMode = "internet" | "local";
const MODE_TEXT: Record<ConnectionMode, { step: string; hint: string }> = {
  internet: {
    step: "Le téléphone peut être sur n’importe quel réseau : Wi-Fi, données mobiles, autre ville ou autre pays.",
    hint: "Un tunnel HTTPS sécurisé relie ton téléphone à cet ordinateur : aucun réglage de box ni de pare-feu. Le Studio doit rester ouvert sur cet ordinateur. Toute personne qui a le lien peut ouvrir ton application : arrête la session quand tu as fini (elle expire aussi au bout de 12 h)."
  },
  local: {
    step: "Connecte le téléphone au même Wi-Fi que cet ordinateur.",
    hint: "Le téléphone et l’ordinateur doivent être sur le même réseau local et le pare-feu doit autoriser le port du Studio. Les fonctions mobiles qui exigent un contexte sécurisé nécessitent le mode « N’importe quel réseau » (HTTPS)."
  }
};
function readMode(): ConnectionMode {
  try { return localStorage.getItem(MODE_KEY) === "local" ? "local" : "internet"; } catch { return "internet"; }
}
let connectionMode: ConnectionMode = readMode();
const DOCK_MIN = 150;
const DOCK_DEFAULT = 260;
let dockMax = false;

function dockMarkup() {
  return `<section id="bk-emulator-dock" class="bk-dock" hidden aria-label="Émulateur mobile">
    <div class="bk-dock-grip" id="bk-dock-grip" role="separator" aria-orientation="horizontal" aria-label="Redimensionner le panneau Émulateur" tabindex="0" title="Glisser pour redimensionner · double-clic pour réinitialiser"></div>
    <header class="bk-dock-head">
      <div class="bk-dock-tabs" role="tablist" aria-label="Panneaux du bas"><button type="button" role="tab" class="bk-dock-tab active" aria-selected="true">Émulateur</button></div>
      <span id="bk-emulator-sync" class="bk-dock-status" role="status" aria-live="polite">Aucune session active</span>
      <div class="bk-dock-actions">
        <button id="bk-emulator-stop" type="button" class="bk-dock-stop" hidden title="Arrêter la session et fermer l’accès">Arrêter</button>
        <button id="bk-emulator-start" type="button" class="bk-dock-primary" title="Démarrer une session de test sur téléphone"><svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M6.5 4.2v11.6L16 10z"/></svg><span>Démarrer une session</span></button>
        <button id="bk-dock-max" type="button" class="bk-dock-icon" title="Agrandir ou rétablir le panneau" aria-label="Agrandir ou rétablir le panneau"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5-5 5 5"/></svg></button>
        <button id="bk-dock-close" type="button" class="bk-dock-icon" title="Fermer le panneau" aria-label="Fermer le panneau Émulateur"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/></svg></button>
      </div>
    </header>
    <div class="bk-dock-body">
      <div class="bk-dock-qr"><div id="bk-emulator-qr"><span>Le QR Code apparaîtra ici</span></div></div>
      <div class="bk-dock-col bk-dock-steps">
        <strong>Connecter un appareil</strong>
        <div class="bk-dock-mode" role="radiogroup" aria-label="Mode de connexion">
          <button type="button" role="radio" data-mode="internet" title="Fonctionne depuis n’importe quel réseau, via un tunnel HTTPS">🌐 N’importe quel réseau</button>
          <button type="button" role="radio" data-mode="local" title="Le téléphone doit être sur le même Wi-Fi que l’ordinateur">📶 Même Wi-Fi</button>
        </div>
        <ol><li id="bk-emulator-step1"></li><li>Scanne le QR Code avec l’appareil photo.</li><li>Ouvre le lien dans Safari ou Chrome.</li></ol>
        <div class="bk-dock-link"><input id="bk-emulator-url" readonly aria-label="Adresse de connexion" placeholder="Démarre une session pour obtenir le lien"><button id="bk-emulator-copy" type="button" disabled>Copier</button></div>
        <p id="bk-emulator-note" class="bk-dock-note" role="status" hidden></p>
      </div>
      <div class="bk-dock-col"><strong>Appareils connectés</strong><div id="bk-emulator-devices" class="bk-dock-devices"><div class="bk-device-empty">Aucun appareil connecté</div></div></div>
      <div class="bk-dock-col bk-dock-hint"><strong>À savoir</strong><p id="bk-emulator-hint"></p></div>
    </div>
  </section>`;
}

function maxDockHeight() { return Math.max(DOCK_MIN, Math.round(window.innerHeight * 0.7)); }
function readDockHeight(): number {
  try { const n = Number(localStorage.getItem(DOCK_HEIGHT_KEY)); if (Number.isFinite(n) && n >= DOCK_MIN) return Math.min(n, maxDockHeight()); } catch { /* stockage indisponible */ }
  return DOCK_DEFAULT;
}
function setDockHeight(dock: HTMLElement, value: number, persist = true) {
  const h = Math.min(Math.max(Math.round(value), DOCK_MIN), maxDockHeight());
  dock.style.height = `${h}px`;
  if (persist) { try { localStorage.setItem(DOCK_HEIGHT_KEY, String(h)); } catch { /* stockage indisponible */ } }
}

/** Panneau du bas : l'émulateur s'affiche au-dessus du pied du Studio, comme le panneau Terminal de VS Code. */
export function isEmulatorDockOpen(): boolean {
  const dock = q<HTMLElement>("#bk-emulator-dock");
  return !!dock && !dock.hidden;
}
export function toggleEmulatorDock(force?: boolean) {
  const dock = q<HTMLElement>("#bk-emulator-dock");
  if (!dock) return;
  const open = force ?? !!dock.hidden;
  dock.hidden = !open;
  document.body.classList.toggle("emulator-dock-open", open);
  if (open) { setDockHeight(dock, dockMax ? maxDockHeight() : readDockHeight(), false); q<HTMLButtonElement>("#bk-emulator-start", dock)?.focus({ preventScroll: true }); }
  window.dispatchEvent(new CustomEvent("berkios:emulator-dock", { detail: { open } }));
}

export function initEmulatorPanel(_titlebar?: HTMLElement) {
  if (q("#bk-emulator-dock")) return;
  const host = q<HTMLElement>("#app") ?? document.body;
  const footer = q<HTMLElement>("#studio-footer", host);
  if (footer) footer.insertAdjacentHTML("beforebegin", dockMarkup()); else host.insertAdjacentHTML("beforeend", dockMarkup());
  const dock = q<HTMLElement>("#bk-emulator-dock")!;
  setDockHeight(dock, readDockHeight(), false);

  q("#bk-dock-close", dock)?.addEventListener("click", () => toggleEmulatorDock(false));
  q<HTMLButtonElement>("#bk-dock-max", dock)?.addEventListener("click", () => {
    dockMax = !dockMax;
    dock.classList.toggle("is-max", dockMax);
    setDockHeight(dock, dockMax ? maxDockHeight() : readDockHeight(), false);
  });

  // Redimensionnement par la poignée du bord haut (souris, toucher, clavier).
  const grip = q<HTMLElement>("#bk-dock-grip", dock)!;
  let startY = 0; let startH = 0; let dragging = false;
  grip.addEventListener("pointerdown", (e) => {
    dragging = true; startY = e.clientY; startH = dock.getBoundingClientRect().height; dockMax = false; dock.classList.remove("is-max");
    grip.setPointerCapture(e.pointerId); dock.classList.add("is-resizing");
  });
  grip.addEventListener("pointermove", (e) => { if (dragging) setDockHeight(dock, startH + (startY - e.clientY), false); });
  const endDrag = () => { if (!dragging) return; dragging = false; dock.classList.remove("is-resizing"); setDockHeight(dock, dock.getBoundingClientRect().height); };
  grip.addEventListener("pointerup", endDrag);
  grip.addEventListener("pointercancel", endDrag);
  grip.addEventListener("dblclick", () => { dockMax = false; dock.classList.remove("is-max"); setDockHeight(dock, DOCK_DEFAULT); });
  grip.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault(); dockMax = false; dock.classList.remove("is-max");
    setDockHeight(dock, dock.getBoundingClientRect().height + (e.key === "ArrowUp" ? 24 : -24));
  });
  window.addEventListener("resize", () => { if (!dock.hidden) setDockHeight(dock, dockMax ? maxDockHeight() : dock.getBoundingClientRect().height, false); });

  const startButton = q<HTMLButtonElement>("#bk-emulator-start", dock)!;
  const stopButton = q<HTMLButtonElement>("#bk-emulator-stop", dock)!;
  const startLabel = q<HTMLElement>("span", startButton)!;
  const modeButtons = Array.from(dock.querySelectorAll<HTMLButtonElement>(".bk-dock-mode button"));
  const note = q<HTMLElement>("#bk-emulator-note", dock)!;
  const syncText = q<HTMLElement>("#bk-emulator-sync", dock)!;
  const setNote = (text: string, warn = false) => { note.hidden = !text; note.textContent = text; note.classList.toggle("warn", warn); };
  const applyMode = () => {
    for (const b of modeButtons) { const on = b.dataset.mode === connectionMode; b.setAttribute("aria-checked", String(on)); b.classList.toggle("on", on); }
    q("#bk-emulator-step1", dock)!.textContent = MODE_TEXT[connectionMode].step;
    q("#bk-emulator-hint", dock)!.textContent = MODE_TEXT[connectionMode].hint;
  };
  const setBusy = (busy: boolean) => { for (const b of modeButtons) b.disabled = busy || !!sessionToken; };
  applyMode();
  for (const b of modeButtons) b.addEventListener("click", () => {
    if (sessionToken) return;
    connectionMode = b.dataset.mode === "local" ? "local" : "internet";
    try { localStorage.setItem(MODE_KEY, connectionMode); } catch { /* stockage indisponible */ }
    applyMode();
  });

  startButton.addEventListener("click", async () => {
    startButton.disabled = true; setBusy(true); setNote("");
    startLabel.textContent = connectionMode === "internet" ? "Ouverture de l’accès…" : "Démarrage…";
    syncText.textContent = connectionMode === "internet" ? "Ouverture du tunnel sécurisé… (jusqu’à 30 secondes)" : "Création de la session…";
    try {
      const response = await fetch("/__berkios/emulator/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: projectSnapshot(), mode: connectionMode })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de démarrer la session.");
      sessionToken = data.token; sessionUrl = data.url;
      q<HTMLInputElement>("#bk-emulator-url", dock)!.value = sessionUrl;
      q<HTMLButtonElement>("#bk-emulator-copy", dock)!.disabled = false;
      q<HTMLButtonElement>("#bk-emulator-copy", dock)!.textContent = "Copier";
      syncText.textContent = data.mode === "internet"
        ? `Session active · accessible depuis n’importe quel réseau${data.provider ? ` (${data.provider})` : ""}`
        : "Session active · réseau local uniquement";
      setNote(data.warning || "", !!data.warning && data.mode !== "internet");
      renderQr(); stopPolling(); pollHandle = window.setInterval(pollDevices, 2500); void pollDevices();
      startLabel.textContent = "Session active"; stopButton.hidden = false; setBusy(true);
    } catch (error) {
      syncText.textContent = error instanceof Error ? error.message : "Erreur";
      startButton.disabled = false; startLabel.textContent = "Réessayer"; setBusy(false);
    }
  });

  stopButton.addEventListener("click", async () => {
    const token = sessionToken;
    stopButton.disabled = true;
    try { if (token) await fetch(`/__berkios/emulator/session/${token}`, { method: "DELETE" }); } catch { /* le serveur expirera la session */ }
    stopPolling(); sessionToken = ""; sessionUrl = "";
    q("#bk-emulator-qr", dock)!.innerHTML = "<span>Le QR Code apparaîtra ici</span>";
    q<HTMLInputElement>("#bk-emulator-url", dock)!.value = "";
    q<HTMLButtonElement>("#bk-emulator-copy", dock)!.disabled = true;
    q("#bk-emulator-devices", dock)!.innerHTML = `<div class="bk-device-empty">Aucun appareil connecté</div>`;
    setNote(""); syncText.textContent = "Aucune session active";
    startLabel.textContent = "Démarrer une session"; startButton.disabled = false;
    stopButton.hidden = true; stopButton.disabled = false; setBusy(false);
  });
  q<HTMLButtonElement>("#bk-emulator-copy", dock)?.addEventListener("click", async () => {
    if (!sessionUrl) return;
    try { await navigator.clipboard.writeText(sessionUrl); q("#bk-emulator-copy", dock)!.textContent = "Copié"; }
    catch { q<HTMLInputElement>("#bk-emulator-url", dock)?.select(); }
  });
  window.addEventListener("berkios:project-saved", () => { void updateProject(); });
  window.addEventListener("beforeunload", stopPolling);
}
