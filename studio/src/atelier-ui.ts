// BERKIOS GRAPHIC Studio — Atelier ExcelPro : interface (v0.7.306)
//
// Fenêtre « Atelier ExcelPro » : connexion avec un compte administrateur du serveur ExcelPro, état du Bridge, commandes à convertir,
// ouverture/enregistrement du projet d'une commande. Active seulement dans le Studio desktop fabriqué pour l'atelier.
import "./atelier.css";
import {
  AtelierError, atelierAvailable, atelierLogin, atelierLogout, atelierSession, atelierUnlocked, atelierVerify, downloadProject, downloadSource,
  finishJob, listOrders, machineName, probeBridge, sendHeartbeat, setMachineName, takeJob, uploadProject,
  type AtelierJob, type AtelierOrder, type BridgeProbe, type HeartbeatReply,
} from "./atelier-core.ts";
import { loadConverter } from "./atelier-loader.ts";

type Desktop = { isDesktop?: boolean; bridgeUrl?: string; platform?: string } | undefined;
export interface AtelierContext {
  studioVersion: string;
  desktop: () => Desktop;
  toast: (message: string, kind?: "info" | "error" | "success") => void;
  confirm: (message: string, okLabel: string) => Promise<boolean>;
  askNavigation: () => Promise<"auto" | "manual" | null>;
  /** Ouvre un projet (.berkios / .berkios.json) dans le Studio. */
  openProject: (fileName: string, text: string) => Promise<void>;
  /** Réglages communs après une conversion (mode autonome, grille importée…). */
  afterConversion: (summary: { sheets: number; cells: number; formulas: number; diagnostics: number; interfaces?: number; models?: number }) => void;
  exportCurrentProject: () => Promise<{ name: string; content: string }>;
  pickLocalWorkbook: () => void;
}

let ctx: AtelierContext;
let root: HTMLElement | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let bridge: BridgeProbe | null = null;
let reply: HeartbeatReply | null = null;
let orders: AtelierOrder[] = [];
let active: { orderId: number; name: string } | null = null;
let message = ""; let busy = false;
const declined = new Set<number>();

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const safeName = (s: string) => s.replace(/[^a-z0-9_-]+/gi, "_").replace(/^_+|_+$/g, "") || "projet";
const errText = (e: unknown) => e instanceof Error ? e.message : "Erreur inconnue";

/** Garde utilisée par main.ts avant toute conversion. */
export function atelierGate(): boolean { return atelierUnlocked(ctx?.desktop()); }

export function syncAtelierMenu() {
  const available = !!ctx && atelierAvailable(ctx.desktop());
  const menu = document.getElementById("menu-atelier"); if (menu) menu.hidden = !available;
  const imp = document.getElementById("menu-excel-import"); if (imp) imp.hidden = !atelierGate();
}

export function initAtelier(context: AtelierContext) {
  ctx = context;
  document.getElementById("menu-atelier")?.addEventListener("click", () => { document.getElementById("backstage")?.setAttribute("hidden", ""); openAtelier(); });
  syncAtelierMenu();
  if (atelierAvailable(ctx.desktop()) && atelierSession()) {
    void atelierVerify().then((ok) => { syncAtelierMenu(); if (ok) startHeartbeat(); });
  }
}

function startHeartbeat() {
  stopHeartbeat();
  void beat();
  timer = setInterval(() => void beat(), 30000);
}
function stopHeartbeat() { if (timer) clearInterval(timer); timer = null; }

async function beat() {
  if (!atelierSession()) { stopHeartbeat(); return; }
  try {
    bridge = await probeBridge(ctx.desktop());
    reply = await sendHeartbeat({ studioVersion: ctx.studioVersion, platform: ctx.desktop()?.platform, probe: bridge });
    message = "";
    for (const job of reply.jobs) if (!declined.has(job.id) && !busy) { await offerJob(job); break; }
  } catch (e) {
    if (e instanceof AtelierError && e.kind === "unauthorized") { stopHeartbeat(); syncAtelierMenu(); }
    message = errText(e);
  }
  render();
}

async function offerJob(job: AtelierJob) {
  const yes = await ctx.confirm(`La console ExcelPro demande d'ouvrir la commande #${job.order_id} (« ${job.app_name} », ${job.filename}). L'ouvrir maintenant ?`, "Ouvrir");
  if (!yes) { declined.add(job.id); return; }
  try { await takeJob(job.id); } catch (e) { ctx.toast(errText(e), "error"); declined.add(job.id); return; }
  await openOrder({ id: job.order_id, app_name: job.app_name, original_filename: job.filename, status: "", user_email: null, platforms: [] }, job.id);
}

async function openOrder(order: AtelierOrder, jobId?: number) {
  if (busy) return;
  busy = true; message = ""; render();
  try {
    const saved = await downloadProject(order.id);
    if (saved) {
      await ctx.openProject(`${safeName(order.app_name)}.berkios`, saved.content);
      ctx.toast(`Commande #${order.id} : projet rouvert (révision ${saved.revision}).`, "success");
    } else {
      const source = await downloadSource(order.id, order.original_filename);
      const navigation = await ctx.askNavigation();
      if (!navigation) { if (jobId) await finishJob(jobId, false, "Ouverture annulée dans le Studio"); busy = false; render(); return; }
      const convert = await loadConverter();
      const converted = await convert(source, [], { navigation });
      await ctx.openProject(`${source.name}.berkios.json`, JSON.stringify(converted.project));
      ctx.afterConversion(converted.summary);
      ctx.toast(`Commande #${order.id} convertie : ${converted.summary.sheets} feuille(s), ${converted.summary.formulas} formule(s), ${converted.summary.diagnostics} diagnostic(s). Pensez à l'enregistrer dans la commande.`, "success");
    }
    active = { orderId: order.id, name: order.app_name };
    if (jobId) await finishJob(jobId, true, saved ? "Projet existant rouvert" : "Classeur converti dans le Studio");
  } catch (e) {
    message = errText(e); ctx.toast(`Commande #${order.id} : ${message}`, "error");
    if (jobId) { try { await finishJob(jobId, false, message.slice(0, 500)); } catch { /* le serveur le saura au prochain battement */ } }
  }
  busy = false; render();
}

async function saveToOrder() {
  if (!active || busy) return;
  busy = true; message = ""; render();
  try {
    const pkg = await ctx.exportCurrentProject();
    const r = await uploadProject(active.orderId, `${safeName(active.name)}.berkios`, pkg.content);
    ctx.toast(`Projet enregistré dans la commande #${active.orderId} (révision ${r.revision}).`, "success");
  } catch (e) { message = errText(e); ctx.toast(message, "error"); }
  busy = false; render();
}

async function refreshOrders() {
  try { orders = (await listOrders()).filter((o) => o.status !== "ready"); message = ""; } catch (e) { message = errText(e); }
  render();
}

export function openAtelier() {
  if (!ctx || !atelierAvailable(ctx.desktop())) { ctx?.toast("L'atelier ExcelPro n'est disponible que dans le Studio desktop de l'atelier.", "error"); return; }
  if (!root) {
    root = document.createElement("div"); root.id = "atelier-root"; root.className = "at-backdrop"; document.body.append(root);
    root.addEventListener("click", (e) => void onClick(e));
    root.addEventListener("submit", (e) => { e.preventDefault(); void onLogin(); });
    root.addEventListener("change", (e) => { const t = e.target as HTMLInputElement; if (t.id === "at-machine") { setMachineName(t.value); if (atelierSession()) void beat(); } });
  }
  root.hidden = false; render();
  if (atelierSession()) { void beat(); void refreshOrders(); }
}
const close = () => { if (root) root.hidden = true; };

async function onLogin() {
  const email = (root!.querySelector("#at-email") as HTMLInputElement).value; const pw = (root!.querySelector("#at-pw") as HTMLInputElement).value;
  busy = true; message = ""; render();
  try { await atelierLogin(email, pw); syncAtelierMenu(); startHeartbeat(); await refreshOrders(); }
  catch (e) { message = errText(e); }
  busy = false; render();
}

async function onClick(e: MouseEvent) {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-at]"); if (!t) { if (e.target === root) close(); return; }
  switch (t.dataset.at) {
    case "close": close(); break;
    case "logout": atelierLogout(); stopHeartbeat(); reply = null; orders = []; active = null; syncAtelierMenu(); render(); break;
    case "refresh": await beat(); await refreshOrders(); break;
    case "local": close(); ctx.pickLocalWorkbook(); break;
    case "save": await saveToOrder(); break;
    case "open": { const o = orders.find((x) => x.id === Number(t.dataset.id)); if (o) { close(); await openOrder(o); } break; }
  }
}

function render() {
  if (!root || root.hidden) return;
  const s = atelierSession();
  const head = `<div class="at-head"><div><h2>Atelier ExcelPro</h2><p>Conversion des classeurs des commandes en projets BERKIOS, réservée aux comptes administrateurs.</p></div><button type="button" data-at="close" class="quiet" aria-label="Fermer">✕</button></div>`;
  const err = message ? `<p class="at-error" role="alert">${esc(message)}</p>` : "";
  if (!s) {
    root.innerHTML = `<div class="at-modal" role="dialog" aria-modal="true">${head}<form autocomplete="on">
      <label>E-mail administrateur<input id="at-email" type="email" autocomplete="username" required></label>
      <label>Mot de passe<input id="at-pw" type="password" autocomplete="current-password" required></label>${err}
      <div class="at-actions"><button type="submit" ${busy ? "disabled" : ""}>${busy ? "Connexion…" : "Se connecter"}</button></div></form></div>`;
    return;
  }
  const ready = reply?.ready;
  const pill = bridge === null ? `<span class="at-pill warn">Vérification…</span>` : ready ? `<span class="at-pill ok">Studio + Bridge opérationnels</span>` : `<span class="at-pill bad">À corriger</span>`;
  const issues = (reply?.issues ?? []).map((m) => `<small class="at-error">⚠ ${esc(m)}</small>`).join("<br>");
  const bridgeLine = bridge ? (bridge.ok ? `Bridge ${esc(bridge.version ?? "")} actif` : "Bridge local injoignable") : "…";
  const rows = orders.length ? orders.map((o) => `<div class="at-row"><span><strong>#${o.id} · ${esc(o.app_name)}</strong><br><small>${esc(o.user_email ?? "")} · ${esc(o.original_filename)}</small></span><button type="button" data-at="open" data-id="${o.id}" ${busy ? "disabled" : ""}>Ouvrir</button></div>`).join("") : `<p>Aucune commande en cours.</p>`;
  root.innerHTML = `<div class="at-modal" role="dialog" aria-modal="true">${head}
    <div class="at-row"><span>Connecté : <strong>${esc(s.email)}</strong><br><small>${bridgeLine} · Studio ${esc(ctx.studioVersion)}</small></span><span>${pill}</span></div>${issues}${err}
    <label>Nom de ce poste (visible dans la console)<input id="at-machine" value="${esc(machineName())}" maxlength="120"></label>
    <div class="at-actions">
      <button type="button" data-at="local" ${busy ? "disabled" : ""}>Importer un classeur local…</button>
      <button type="button" data-at="save" ${!active || busy ? "disabled" : ""} title="${active ? "" : "Ouvrez d'abord une commande"}">Enregistrer dans la commande${active ? ` #${active.orderId}` : ""}</button>
      <button type="button" data-at="refresh" ${busy ? "disabled" : ""}>Actualiser</button>
      <button type="button" data-at="logout">Se déconnecter</button>
    </div>
    <h3>Commandes</h3>${rows}</div>`;
}
