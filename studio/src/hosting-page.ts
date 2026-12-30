// Page « Hébergement » du Studio (plein écran, responsive) — v0.7.276.
// Quatre vues : Applications hébergées, Déployer le projet, Excel Cloud, Serveur (connexion).
// Toute la logique réseau est dans hosting.ts ; cette page ne fait que l'afficher.
import {
  HostingError, appLogs, appStatus, backendSpecOf, controlApp, currentConnection, currentToken, deployApp, deployReadiness,
  describeError, isValidAppId, keysFileText, listApps, normalizeServerUrl, parseOrigins, removeApp, saveServerUrl, savedServerUrl,
  slugifyAppId, statusInfo, testConnection, updateSchema,
  type Connection, type DeployResult, type HostedApp, type HostedAppStatus,
} from "./hosting.ts";
import { esc, icon, relativeTime } from "./ui-kit.ts";
import { cachedAccount } from "./account.ts";
import { backendClick, backendHtml, backendInput, backendSubmit, enterBackend, initBackendView, resetBackend } from "./autobackend-view.ts";
import type { ProjectBackend } from "./model/project.ts";
import { SITES_DOMAIN, SITES_MANAGE_URL, canCreateSite, canPublish, fmtBytes, isValidSiteId, planNotice, siteCreate, siteDeploy, siteIdFor, siteList, sitePlan, siteUrlOf, type SitePlan, type SiteRow } from "./sites-hosting.ts";
import { cloudChange, cloudClick, cloudDrop, cloudHtml, cloudInput, cloudSubmit, enterCloud, initCloudView, leaveCloud, resetCloud } from "./excel-cloud-view.ts";

export interface HostingPageHooks {
  toast(message: string, kind?: "info" | "error" | "success"): void;
  /** Projet ouvert dans le Studio (lecture seule : seuls modèles et relations sont envoyés). */
  project(): Record<string, unknown>;
  /** Génère le site du projet (moteur « Site web (HTML) ») et renvoie l'archive ZIP, sans rien écrire sur le disque. */
  /** Enregistre (ou retire) le serveur AutoBackend relié au projet client-serveur. */
  setBackend?(backend: ProjectBackend | null): void;
  openAccount?(): void;
  siteArchive(siteUrl: string): Promise<{ ok: true; blob: Blob; fileCount: number; pages: number; warnings: string[] } | { ok: false; message: string }>;
}

type Tab = "apps" | "deploy" | "sites" | "cloud" | "server" | "backend";
type Conn = "unknown" | "checking" | "ok" | "error";

const HASH = "#/hebergement";
const ALL_TABS: Array<{ id: Tab; label: string; ico: string }> = [
  { id: "backend", label: "Serveur AutoBackend", ico: "server" },
  { id: "apps", label: "Applications", ico: "layers" },
  { id: "deploy", label: "Déployer", ico: "rocket" },
  { id: "sites", label: "Site web", ico: "external" },
  { id: "cloud", label: "Excel Cloud", ico: "database" },
  { id: "server", label: "Serveur", ico: "server" },
];
/** Un projet client-serveur est TOUJOURS hébergé par AutoBackend : pas de déploiement d'API autonome ni de site. Les autres projets ne voient pas l'onglet AutoBackend. */
const isClientServer = () => (hooks?.project() as { architecture?: string } | undefined)?.architecture === "client-serveur";
const visibleTabs = () => ALL_TABS.filter((t) => (t.id === "backend" ? isClientServer() : isClientServer() ? t.id === "cloud" || t.id === "server" : true));

let hooks: HostingPageHooks;
let root: HTMLElement | null = null;
let tab: Tab = "apps";
let conn: Conn = "unknown";
let connMessage = "";
let apps: HostedApp[] = [];
let statuses = new Map<string, HostedAppStatus>();
let listError = "";
let loaded = false;
let busy = "";                // clé de l'action en cours (désactive les boutons concernés)
let lastDeploy: DeployResult | null = null;
let logsFor: { id: string; text: string; loading: boolean; error: string } | null = null;
let confirmDelete: { id: string; purge: boolean; typed: string } | null = null;
// Site web (hébergement de sites statiques)
let sPlan: SitePlan | null = null;
let sRows: SiteRow[] = [];
let sLoaded = false;
let sError = "";
let sLast: { url: string; id: string; version: number; files: number; bytes: number; warnings: string[] } | null = null;
const sForm = { target: "", id: "", idTouched: false, note: "" };
// Formulaires (conservés entre deux rendus)
const form = { id: "", idTouched: false, name: "", origins: "", url: "" };

export function initHostingPage(h: HostingPageHooks) {
  hooks = h;
  if (root) return;
  root = document.createElement("section");
  root.id = "hosting-page";
  root.className = "hs-page";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Hébergement BERKIOS");
  root.innerHTML = `<div class="hs-glow" aria-hidden="true"></div>
    <header class="hs-top"><div class="hs-brand"><span class="hs-logo">${icon("cloud", 22)}</span><span><b>Hébergement</b><small>Publiez vos données et vos API</small></span></div>
      <span class="hs-chip" id="hs-chip" role="status"></span>
      <button type="button" class="hs-back" data-hs="close">${icon("back", 16)}<span>Retour au Studio</span></button></header>
    <nav class="hs-tabs" role="tablist" aria-label="Sections de l’hébergement" id="hs-tabs"></nav>
    <main class="hs-main" id="hs-main" tabindex="-1"></main>
    <div class="hs-live" id="hs-live" aria-live="polite" role="status"></div>`;
  document.body.appendChild(root);
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("submit", onSubmit);
  root.addEventListener("keydown", onTabKeys);
  root.addEventListener("change", (e) => { if (backendInput(e.target as HTMLElement)) return; cloudChange(e.target as HTMLElement); });
  root.addEventListener("dragover", (e) => { cloudDrop(e); });
  root.addEventListener("drop", (e) => { cloudDrop(e); });
  initBackendView({ connection, toast: (m, k) => hooks.toast(m, k), rerender: render, project: () => hooks.project(), setBackend: (b) => hooks.setBackend?.(b), openAccount: () => { hideHostingPage(); hooks.openAccount?.(); } });
  initCloudView({ connection, toast: (m, k) => hooks.toast(m, k), rerender: render, projectName: () => String(hooks.project().name ?? "") });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isHostingPageOpen()) { if (logsFor) { logsFor = null; render(); } else hideHostingPage(); } });
  window.addEventListener("hashchange", () => { if (location.hash === HASH) showHostingPage(); else if (isHostingPageOpen()) hideHostingPage(true); });
}

/** Change d'onglet en arrêtant/démarrant ce que l'onglet quitté ou ouvert fait en arrière-plan (suivi d'importation). */
function setTab(next: Tab) {
  if (tab === "cloud" && next !== "cloud") leaveCloud();
  tab = next;
  if (next === "cloud") void enterCloud();
  if (next === "sites" && connection() && !sLoaded) void loadSites();
  if (next === "backend") void enterBackend();
}

export function openHostingFromHash(): boolean { if (location.hash !== HASH) return false; showHostingPage(); return true; }
export function isHostingPageOpen(): boolean { return !!root && !root.hidden; }

export function showHostingPage(options: { tab?: Tab } = {}) {
  if (!root) return;
  const saved = savedServerUrl();
  if (!form.url) form.url = saved;
  if (!form.name) form.name = String(hooks.project().name ?? "");
  if (!form.idTouched) form.id = slugifyAppId(form.name);
  const c = currentConnection();
  setTab(options.tab && visibleTabs().some((t) => t.id === options.tab) ? options.tab : isClientServer() ? "backend" : c ? "apps" : "server");
  root.hidden = false;
  document.body.classList.add("hs-open");
  try { history.replaceState(null, "", HASH); } catch { /* hash indisponible */ }
  render();
  if (c && !loaded) void refresh();
  queueMicrotask(() => root?.querySelector<HTMLElement>("#hs-main")?.focus({ preventScroll: true }));
}

export function hideHostingPage(fromHash = false) {
  if (!root) return;
  root.hidden = true;
  leaveCloud();
  document.body.classList.remove("hs-open");
  if (!fromHash && location.hash === HASH) { try { history.replaceState(null, "", location.pathname + location.search); } catch { /* hash indisponible */ } }
}

// ───────────── Données ─────────────
function connection(): Connection | null { return currentConnection(); }

async function refresh(quiet = false) {
  const c = connection();
  if (!c) return;
  if (!quiet) { busy = "list"; render(); }
  try {
    apps = await listApps(c); listError = ""; conn = "ok"; connMessage = ""; loaded = true;
    busy = ""; render();
    const results = await Promise.allSettled(apps.slice(0, 30).map((a) => appStatus(c, a.id)));
    statuses = new Map(results.flatMap((r) => (r.status === "fulfilled" ? [[r.value.id, r.value] as const] : [])));
  } catch (error) {
    listError = describeError(error);
    if (error instanceof HostingError && error.kind === "unauthorized") { conn = "error"; connMessage = listError; resetCloud(); setTab("server"); }
  }
  busy = ""; render();
}

async function act<T>(key: string, label: string, run: () => Promise<T>, after?: (r: T) => void): Promise<void> {
  if (busy) return;
  busy = key; announce(`${label}…`); render();
  try { const r = await run(); after?.(r); }
  catch (error) { hooks.toast(describeError(error), "error"); announce(describeError(error)); }
  busy = ""; render();
}
function announce(text: string) { const el = root?.querySelector<HTMLElement>("#hs-live"); if (el) el.textContent = text; }

// ───────────── Rendu ─────────────
function render() {
  const main = root?.querySelector<HTMLElement>("#hs-main");
  if (!root || !main) return;
  const scroll = main.scrollTop;
  const focusedKey = (document.activeElement as HTMLElement | null)?.dataset?.focusKey;
  root.querySelector<HTMLElement>("#hs-tabs")!.innerHTML = visibleTabs().map((t) => `<button type="button" role="tab" id="hs-tab-${t.id}" data-hs-tab="${t.id}" aria-selected="${tab === t.id}" aria-controls="hs-main" tabindex="${tab === t.id ? 0 : -1}">${icon(t.ico, 16)}<span>${t.label}</span>${t.id === "apps" && apps.length ? `<em>${apps.length}</em>` : ""}</button>`).join("");
  const chip = root.querySelector<HTMLElement>("#hs-chip")!;
  const c = connection();
  const tone = conn === "ok" ? "ok" : conn === "error" ? "bad" : "idle";
  chip.className = `hs-chip ${tone}`;
  chip.innerHTML = `<i aria-hidden="true"></i>${c ? (conn === "ok" ? `Connecté · ${esc(hostOf(c.baseUrl))}` : conn === "checking" ? "Vérification…" : conn === "error" ? "Connexion refusée" : `Serveur ${esc(hostOf(c.baseUrl))}`) : "Aucun serveur"}`;
  main.setAttribute("aria-labelledby", `hs-tab-${tab}`);
  main.innerHTML = tab === "backend" ? backendHtml() : tab === "apps" ? appsView() : tab === "deploy" ? deployView() : tab === "sites" ? sitesView() : tab === "cloud" ? cloudView() : serverView();
  main.scrollTop = scroll;
  if (focusedKey) root.querySelector<HTMLElement>(`[data-focus-key="${focusedKey}"]`)?.focus({ preventScroll: true });
  const dlg = root.querySelector<HTMLElement>(".hs-drawer");
  if (dlg) { const pre = dlg.querySelector("pre"); if (pre && !logsFor?.loading) pre.scrollTop = pre.scrollHeight; }
}
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u; } };

function notConnected(what: string): string {
  return `<div class="hs-empty">${icon("server", 28)}<h2>Aucun serveur d’hébergement connecté</h2><p>${esc(what)}</p><button type="button" class="hs-btn primary" data-hs-tab="server">${icon("server", 16)}Connecter un serveur</button></div>`;
}

// ─── Applications
function appsView(): string {
  if (!connection()) return notConnected("Connectez votre serveur berkios_server pour voir, démarrer, arrêter et supprimer vos applications hébergées.");
  const head = `<div class="hs-head"><div><h1>Applications hébergées</h1><p>${apps.length ? `${apps.length} application${apps.length > 1 ? "s" : ""} sur ${esc(hostOf(connection()!.baseUrl))}` : "Chaque application a son conteneur isolé, son réseau privé et son volume de données."}</p></div>
    <div class="hs-actions"><button type="button" class="hs-btn" data-hs="refresh" ${busy === "list" ? "disabled" : ""}>${icon("refresh", 16)}Actualiser</button><button type="button" class="hs-btn primary" data-hs-tab="deploy">${icon("rocket", 16)}Déployer ce projet</button></div></div>`;
  if (busy === "list" && !loaded) return `${head}<div class="hs-grid">${[1, 2].map(() => `<div class="hs-card skeleton" aria-hidden="true"><span></span><span></span><span></span></div>`).join("")}</div>`;
  if (listError) return `${head}<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(listError)}</span><button type="button" class="hs-btn" data-hs="refresh">Réessayer</button></div>`;
  if (!apps.length) return `${head}<div class="hs-empty">${icon("cloud", 28)}<h2>Rien n’est hébergé pour l’instant</h2><p>Déployez le projet ouvert : le Studio génère l’API REST, la base et les clés d’accès, puis le serveur le met en ligne en HTTPS.</p><button type="button" class="hs-btn primary" data-hs-tab="deploy">${icon("rocket", 16)}Déployer ce projet</button></div>`;
  return `${head}${lastDeploy ? deployResultCard(lastDeploy) : ""}<div class="hs-grid">${apps.map(appCard).join("")}</div>${logsFor ? logsDrawer() : ""}${confirmDelete ? deleteDialog() : ""}`;
}

function appCard(a: HostedApp): string {
  const st = statuses.get(a.id);
  const info = statusInfo(st?.container === "running" ? "running" : st?.container === "exited" || st?.container === "absent" ? (st.container === "absent" ? "failed" : "stopped") : a.status);
  const url = st?.url ?? "";
  const running = a.status === "running" || st?.container === "running";
  const b = (k: string) => (busy === `${k}:${a.id}` ? "disabled" : busy ? "disabled" : "");
  const health = st?.health ? `<span class="hs-meta">Santé : ${esc(st.health === "healthy" ? "bonne" : st.health === "unhealthy" ? "défaillante" : st.health)}</span>` : "";
  return `<article class="hs-card" aria-label="${esc(a.name)}">
    <div class="hs-card-top"><div><h3>${esc(a.name)}</h3><code>${esc(a.id)}</code></div><span class="hs-pill ${info.tone}"><i aria-hidden="true"></i>${esc(busy.endsWith(`:${a.id}`) ? "En cours…" : info.label)}</span></div>
    ${url ? `<div class="hs-url"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url.replace(/^https:\/\//, ""))}</a><button type="button" class="hs-icon-btn" data-hs-copy="${esc(url)}" aria-label="Copier l’adresse de ${esc(a.name)}">${icon("copy", 15)}</button></div>` : `<div class="hs-url muted">Adresse en cours de lecture…</div>`}
    <div class="hs-card-meta">${health}<span class="hs-meta">Mise à jour ${esc(relativeTime(a.updatedAt) || "—")}</span></div>
    <div class="hs-card-actions">
      ${running ? `<button type="button" class="hs-btn sm" data-hs-app="stop" data-id="${esc(a.id)}" ${b("stop")}>${icon("stop", 14)}Arrêter</button><button type="button" class="hs-btn sm" data-hs-app="restart" data-id="${esc(a.id)}" ${b("restart")}>${icon("refresh", 14)}Redémarrer</button>`
        : `<button type="button" class="hs-btn sm primary" data-hs-app="start" data-id="${esc(a.id)}" ${b("start")}>${icon("play", 14)}Démarrer</button>`}
      <button type="button" class="hs-btn sm" data-hs-app="logs" data-id="${esc(a.id)}">${icon("list", 14)}Journaux</button>
      <button type="button" class="hs-btn sm" data-hs-app="update" data-id="${esc(a.id)}" ${b("update")} title="Envoie le schéma de données du projet ouvert (ajouts de tables et de colonnes uniquement)">${icon("upload", 14)}Mettre à jour le schéma</button>
      <button type="button" class="hs-btn sm danger" data-hs-app="delete" data-id="${esc(a.id)}" ${busy ? "disabled" : ""}>${icon("trash", 14)}Supprimer</button>
    </div></article>`;
}

function logsDrawer(): string {
  const l = logsFor!;
  return `<aside class="hs-drawer" role="dialog" aria-modal="false" aria-label="Journaux de ${esc(l.id)}"><header><b>Journaux · ${esc(l.id)}</b><span><button type="button" class="hs-btn sm" data-hs="logs-refresh">${icon("refresh", 14)}Actualiser</button><button type="button" class="hs-btn sm" data-hs="logs-close">Fermer</button></span></header>
    ${l.error ? `<div class="hs-alert bad" role="alert">${esc(l.error)}</div>` : ""}<pre tabindex="0">${l.loading ? "Chargement…" : esc(l.text || "(aucune ligne)")}</pre></aside>`;
}

function deleteDialog(): string {
  const d = confirmDelete!;
  const ok = d.typed === d.id;
  return `<div class="hs-modal-back"><form class="hs-modal" data-hs-form="delete" role="alertdialog" aria-modal="true" aria-labelledby="hs-del-t">
    <h2 id="hs-del-t">Supprimer « ${esc(d.id)} » ?</h2>
    <p>L’application sera arrêtée et retirée : conteneur, réseau et adresse HTTPS. Ses clés d’API cesseront de fonctionner.</p>
    <label class="hs-check"><input type="checkbox" data-hs-purge ${d.purge ? "checked" : ""}><span><b>Supprimer aussi les données</b><small>${d.purge ? "Les données du client seront détruites définitivement." : "Par défaut, le volume de données est conservé."}</small></span></label>
    <label class="hs-field">Tapez <code>${esc(d.id)}</code> pour confirmer<input type="text" autocomplete="off" spellcheck="false" data-hs-del-typed data-focus-key="del" value="${esc(d.typed)}"></label>
    <div class="hs-modal-actions"><button type="button" class="hs-btn" data-hs="delete-cancel">Annuler</button><button type="submit" class="hs-btn danger solid" id="hs-del-ok" ${ok && !busy ? "" : "disabled"}>${icon("trash", 14)}Supprimer${d.purge ? " avec les données" : ""}</button></div></form></div>`;
}

// ─── Déployer
function deployView(): string {
  if (!connection()) return notConnected("Connectez votre serveur berkios_server pour déployer le projet ouvert.");
  const project = hooks.project();
  const rd = deployReadiness(project);
  const spec = backendSpecOf(project);
  const exists = apps.some((a) => a.id === form.id);
  const idOk = isValidAppId(form.id);
  const origins = parseOrigins(form.origins);
  const models = (spec.dataModels as Array<{ name?: string; fields?: unknown[] }>).slice(0, 12);
  return `<div class="hs-head"><div><h1>Déployer le projet</h1><p>Le Studio envoie le schéma de données ; le serveur crée l’API REST, la base SQLite isolée et les clés d’accès.</p></div></div>
  ${lastDeploy ? deployResultCard(lastDeploy) : ""}
  <div class="hs-two">
    <form class="hs-panel" data-hs-form="deploy" novalidate aria-labelledby="hs-dep-t">
      <h2 id="hs-dep-t">Paramètres</h2>
      <label class="hs-field">Nom de l’application<input type="text" maxlength="120" data-hs-input="name" data-focus-key="name" value="${esc(form.name)}"></label>
      <label class="hs-field">Identifiant (adresse)<input type="text" maxlength="40" autocomplete="off" spellcheck="false" data-hs-input="id" data-focus-key="id" value="${esc(form.id)}" aria-describedby="hs-id-hint" aria-invalid="${!idOk}">
        <small id="hs-id-hint" class="${idOk ? "" : "bad"}">${idOk ? (exists ? `« ${esc(form.id)} » existe déjà : le schéma sera mis à jour, les clés et les données sont conservées.` : `Adresse : <b>${esc(form.id)}</b>.<i>domaine du serveur</i>`) : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre, sans « -- » ni tiret final."}</small></label>
      <label class="hs-field">Origines autorisées (CORS)<textarea rows="3" spellcheck="false" placeholder="https://mon-site.exemple.cd" data-hs-input="origins" data-focus-key="origins">${esc(form.origins)}</textarea>
        <small id="hs-origins-hint" class="${origins.rejected.length ? "bad" : ""}">${origins.rejected.length ? `Origine invalide : ${esc(origins.rejected.join(", "))} (forme attendue : https://domaine, sans chemin).` : "Sites web autorisés à appeler l’API depuis un navigateur. Une par ligne ; vide = aucune."}</small></label>
      <button type="submit" class="hs-btn primary lg" id="hs-deploy-btn" ${!rd.canDeploy || !idOk || origins.rejected.length || !form.name.trim() || busy ? "disabled" : ""}>${icon("rocket", 16)}${busy === "deploy" ? "Déploiement en cours…" : exists ? "Mettre à jour le schéma" : "Déployer"}</button>
      ${busy === "deploy" ? `<p class="hs-note">Création du réseau, du volume et du conteneur : cela peut prendre une minute. Ne fermez pas cette page.</p>` : ""}
    </form>
    <section class="hs-panel" aria-labelledby="hs-chk-t"><h2 id="hs-chk-t">Avant de publier</h2>
      <ul class="hs-checks">${rd.items.map((i) => `<li class="${i.level}">${icon(i.level === "ok" ? "check" : "alert", 16)}<span>${esc(i.text)}</span></li>`).join("")}</ul>
      ${models.length ? `<h3>Modèles exposés</h3><ul class="hs-models">${models.map((m) => `<li><b>${esc(m.name ?? "sans nom")}</b><small>${Array.isArray(m.fields) ? m.fields.length : 0} champ${(Array.isArray(m.fields) ? m.fields.length : 0) > 1 ? "s" : ""}</small></li>`).join("")}${spec.dataModels.length > models.length ? `<li class="more">+ ${spec.dataModels.length - models.length} autre(s)</li>` : ""}</ul>` : ""}
      <p class="hs-note">Poids envoyé : ${(rd.payloadBytes / 1024).toFixed(1)} Ko.</p>
    </section>
  </div>`;
}

function deployResultCard(r: DeployResult): string {
  const hasKeys = !!(r.adminKey || r.writeKey);
  return `<section class="hs-result" role="status" aria-labelledby="hs-res-t"><div class="hs-result-head">${icon("check", 20)}<div><h2 id="hs-res-t">« ${esc(r.id)} » est en ligne</h2><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a></div><button type="button" class="hs-icon-btn" data-hs="result-close" aria-label="Fermer ce message">×</button></div>
    ${hasKeys ? `<div class="hs-alert warn">${icon("key", 18)}<span><b>Copiez vos clés maintenant.</b> ${esc(r.note || "Elles ne seront plus affichées.")} Le serveur n’en garde que l’empreinte.</span></div>
    <dl class="hs-keys">${r.adminKey ? `<div><dt>Clé admin</dt><dd><code>${esc(r.adminKey)}</code><button type="button" class="hs-icon-btn" data-hs-copy="${esc(r.adminKey)}" aria-label="Copier la clé admin">${icon("copy", 15)}</button></dd></div>` : ""}${r.writeKey ? `<div><dt>Clé écriture</dt><dd><code>${esc(r.writeKey)}</code><button type="button" class="hs-icon-btn" data-hs-copy="${esc(r.writeKey)}" aria-label="Copier la clé écriture">${icon("copy", 15)}</button></dd></div>` : ""}</dl>
    <div class="hs-modal-actions start"><button type="button" class="hs-btn" data-hs="keys-download">${icon("download", 15)}Télécharger les clés</button><button type="button" class="hs-btn primary" data-hs="result-close">J’ai conservé mes clés</button></div>` : ""}
    ${(r.warnings ?? []).length ? `<ul class="hs-warnings">${(r.warnings ?? []).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</section>`;
}

// ─── Site web
async function loadSites() {
  const c = connection();
  if (!c) return;
  busy = "sites-load"; sError = ""; render();
  try {
    sPlan = await sitePlan(c);
    sRows = sPlan.access.state === "none" ? [] : await siteList(c);
    sLoaded = true;
    if (!sForm.target || (sForm.target !== "__new" && !sRows.some((r) => r.id === sForm.target))) {
      const mine = siteIdFor(String(hooks.project().name ?? ""));
      sForm.target = sRows.some((r) => r.id === mine) ? mine : sRows[0]?.id ?? "__new";
    }
    if (!sForm.idTouched) sForm.id = siteIdFor(String(hooks.project().name ?? ""));
  } catch (error) {
    sError = describeError(error);
    if (error instanceof HostingError && error.kind === "unauthorized") { conn = "error"; connMessage = sError; setTab("server"); }
  }
  busy = ""; render();
}

function sitesView(): string {
  if (!connection()) return notConnected("L’hébergement de sites web s’exécute sur votre serveur BERKIOS : connectez-vous pour publier le site de ce projet.");
  const head = `<div class="hs-head"><div><h1>Site web</h1><p>Publiez le site généré par le moteur « Site web (HTML) » à une adresse en ligne en HTTPS : <b>nom.${esc(SITES_DOMAIN)}</b>.</p></div><button type="button" class="hs-btn" data-hs="sites-refresh" ${busy ? "disabled" : ""}>${icon("refresh", 15)}Actualiser</button></div>`;
  if (!sLoaded || !sPlan) return `${head}${sError ? `<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(sError)}</span></div>` : `<p class="hs-note" role="status">Chargement…</p>`}`;
  const notice = planNotice(sPlan), allowed = canPublish(sPlan), canNew = canCreateSite(sPlan, sRows);
  const newTarget = sForm.target === "__new";
  const id = newTarget ? sForm.id : sForm.target, idOk = isValidSiteId(id), taken = newTarget && sRows.some((r) => r.id === id);
  const ready = allowed && idOk && !taken && !busy && (!newTarget || canNew);
  const noticeHtml = notice ? `<div class="hs-alert ${notice.kind === "bad" ? "bad" : notice.kind === "warn" ? "warn" : "ok"}" role="status">${icon(notice.kind === "info" ? "check" : "alert", 18)}<span>${esc(notice.text)} <a href="${esc(SITES_MANAGE_URL)}" target="_blank" rel="noopener noreferrer">Voir les offres</a></span></div>` : "";
  const last = sLast ? `<section class="hs-result" role="status" aria-labelledby="hs-site-res"><div class="hs-result-head">${icon("check", 20)}<div><h2 id="hs-site-res">Version ${sLast.version} en ligne</h2><a href="${esc(sLast.url)}" target="_blank" rel="noopener noreferrer">${esc(sLast.url)}</a></div><button type="button" class="hs-icon-btn" data-hs="sites-result-close" aria-label="Fermer">✕</button></div>
    <p class="hs-note">${sLast.files} fichier(s), ${esc(fmtBytes(sLast.bytes))}. Variables d’environnement, domaines personnalisés et versions : <a href="${esc(SITES_MANAGE_URL)}" target="_blank" rel="noopener noreferrer">gérer sur ExcelPro</a>.</p>
    ${sLast.warnings.length ? `<ul class="hs-warnings">${sLast.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</section>` : "";
  const list = sRows.length ? `<ul class="hs-models">${sRows.map((r) => `<li><b>${esc(r.name)}</b><small><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url.replace(/^https:\/\//, ""))}</a> · ${r.currentVersion ? `version ${r.currentVersion}` : "pas encore publié"} · ${esc(fmtBytes(r.storageBytes))}</small></li>`).join("")}</ul>` : `<p class="hs-note">Aucun site pour l’instant.</p>`;
  const lim = sPlan.limits;
  return `${head}${noticeHtml}${last}
  <div class="hs-two">
    <form class="hs-panel" data-hs-form="site-publish" novalidate aria-labelledby="hs-site-t">
      <h2 id="hs-site-t">Publier ce projet</h2>
      <label class="hs-field">Site<select data-hs-input="s-target" data-focus-key="s-target">${sRows.map((r) => `<option value="${esc(r.id)}" ${sForm.target === r.id ? "selected" : ""}>${esc(r.name)} — ${esc(r.id)}</option>`).join("")}${canNew ? `<option value="__new" ${newTarget ? "selected" : ""}>Nouveau site…</option>` : ""}</select></label>
      ${newTarget ? `<label class="hs-field">Adresse du nouveau site<input type="text" maxlength="40" autocomplete="off" spellcheck="false" data-hs-input="s-id" data-focus-key="s-id" value="${esc(sForm.id)}" aria-invalid="${!idOk || taken}">
        <small id="hs-sid-hint" class="${idOk && !taken ? "" : "bad"}">${taken ? "Ce site existe déjà : choisissez-le dans la liste." : idOk ? `Adresse : <b>${esc(siteUrlOf(sForm.id))}</b>` : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre."}</small></label>` : ""}
      <label class="hs-field">Note de version (facultatif)<input type="text" maxlength="200" data-hs-input="s-note" data-focus-key="s-note" value="${esc(sForm.note)}" placeholder="ex. nouvelle page Contact"></label>
      <button type="submit" class="hs-btn primary lg" id="hs-site-btn" ${ready ? "" : "disabled"}>${icon("rocket", 16)}${busy === "site-publish" ? "Publication en cours…" : "Publier le site"}</button>
      ${busy === "site-publish" ? `<p class="hs-note">Génération des pages puis envoi au serveur. Ne fermez pas cette page.</p>` : ""}
      ${!allowed && sPlan.access.state !== "none" ? "" : !allowed ? `<p class="hs-note">Choisissez une offre Starter ou Pro sur ExcelPro pour publier.</p>` : ""}
    </form>
    <section class="hs-panel" aria-labelledby="hs-sites-t"><h2 id="hs-sites-t">Vos sites${lim ? ` <small>${sRows.length} / ${lim.sites}</small>` : ""}</h2>
      ${sPlan.label ? `<p class="hs-note">Offre <b>${esc(sPlan.label)}</b>${sPlan.access.expiresAt ? ` jusqu’au ${esc(sPlan.access.expiresAt.slice(0, 10))}` : ""} · ${esc(fmtBytes(sPlan.usage.storageBytes))} utilisés${lim ? ` (${lim.storageMb >= 1024 ? lim.storageMb / 1024 + " Go" : lim.storageMb + " Mo"} par site)` : ""}.</p>` : ""}
      ${list}
      <p class="hs-note">Le projet doit contenir au moins une interface de type « page ». Chaque publication crée une version ; vous pouvez revenir en arrière depuis ExcelPro.</p>
    </section>
  </div>`;
}

async function publishSite() {
  const c = connection();
  if (!c || busy || !sPlan) return;
  const newTarget = sForm.target === "__new", id = newTarget ? sForm.id : sForm.target;
  if (!isValidSiteId(id) || !canPublish(sPlan) || (newTarget && (!canCreateSite(sPlan, sRows) || sRows.some((r) => r.id === id)))) return;
  busy = "site-publish"; announce("Publication du site…"); render();
  try {
    const built = await hooks.siteArchive(siteUrlOf(id));
    if (!built.ok) { hooks.toast(built.message, "error"); announce(built.message); busy = ""; render(); return; }
    if (newTarget) await siteCreate(c, id, String(hooks.project().name ?? id).slice(0, 120) || id);
    const r = await siteDeploy(c, id, built.blob, sForm.note.trim());
    sLast = { id, url: r.url || siteUrlOf(id), version: r.deployed?.version ?? r.currentVersion ?? 0, files: r.deployed?.files ?? built.fileCount, bytes: r.deployed?.bytes ?? built.blob.size, warnings: built.warnings };
    sForm.note = ""; sForm.target = id;
    hooks.toast(`Site en ligne : ${sLast.url}`, "success");
    sLoaded = false; busy = ""; await loadSites();
    return;
  } catch (error) { hooks.toast(describeError(error), "error"); announce(describeError(error)); sLoaded = false; busy = ""; void loadSites(); return; }
}

// ─── Excel Cloud (vue dédiée : excel-cloud-view.ts)
function cloudView(): string {
  if (!connection()) return notConnected("Excel Cloud s’exécute sur votre serveur d’hébergement : connectez-le pour importer un classeur Excel dans PostgreSQL.");
  return cloudHtml();
}

// ─── Serveur
function serverView(): string {
  const c = connection(), me = cachedAccount();
  const signedIn = Boolean(currentToken());
  return `<div class="hs-head"><div><h1>Serveur d’hébergement</h1><p>Vos applications sont hébergées sur le serveur BERKIOS et liées à votre compte : vous seul les voyez et les gérez.</p></div></div>
  <div class="hs-two">
    <form class="hs-panel" data-hs-form="server" novalidate aria-labelledby="hs-sv-t"><h2 id="hs-sv-t">Connexion</h2>
      <div class="hs-alert ${signedIn ? "ok" : "bad"}" role="status">${icon(signedIn ? "check" : "alert", 18)}<span>${signedIn ? `Connecté avec votre compte BERKIOS${me?.email ? ` : <b>${esc(me.email)}</b>` : ""}.` : "Connectez-vous d’abord à votre compte BERKIOS (identifiant et mot de passe) depuis la page Compte du Studio."}</span></div>
      <label class="hs-field">Serveur<input type="text" inputmode="url" autocomplete="off" spellcheck="false" data-hs-input="url" data-focus-key="url" value="${esc(form.url || savedServerUrl())}"><small>Par défaut : le serveur BERKIOS. Ne changez cette adresse que pour un serveur à vous.</small></label>
      ${conn === "error" && connMessage ? `<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(connMessage)}</span></div>` : ""}
      ${conn === "ok" ? `<div class="hs-alert ok" role="status">${icon("check", 18)}<span>Connexion établie${loaded ? ` · ${apps.length} application${apps.length > 1 ? "s" : ""}` : ""}.</span></div>` : ""}
      <div class="hs-modal-actions start"><button type="submit" class="hs-btn primary" ${busy === "connect" || !signedIn ? "disabled" : ""}>${icon("shield", 16)}${busy === "connect" ? "Vérification…" : c ? "Revérifier la connexion" : "Se connecter au serveur"}</button></div>
    </form>
    <section class="hs-panel" aria-labelledby="hs-help-t"><h2 id="hs-help-t">Comment ça marche</h2>
      <ol class="hs-help"><li>Vous vous connectez à votre compte BERKIOS : aucun jeton à saisir.</li><li>Vous déployez votre projet : il reçoit une adresse HTTPS et ses propres clés d’API.</li><li>Le nombre d’applications hébergées dépend de votre offre.</li><li>Pour Excel Cloud, l’entreprise est attribuée automatiquement à votre compte.</li></ol>
      <p class="hs-note">Un HTTP non chiffré n’est accepté que pour <code>localhost</code>.</p>
    </section>
  </div>`;
}

// ───────────── Événements ─────────────
function onTabKeys(e: KeyboardEvent) {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-hs-tab][role=tab]");
  if (!t || (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End")) return;
  const i = visibleTabs().findIndex((x) => x.id === tab);
  const next = e.key === "Home" ? 0 : e.key === "End" ? visibleTabs().length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + visibleTabs().length) % visibleTabs().length;
  e.preventDefault(); setTab(visibleTabs()[next].id); render();
  root?.querySelector<HTMLElement>(`#hs-tab-${tab}`)?.focus();
}

function onInput(e: Event) {
  const el = e.target as HTMLInputElement;
  if (backendInput(el)) return;
  if (cloudInput(el)) return;
  if (el.matches("[data-hs-del-typed]") && confirmDelete) {
    confirmDelete.typed = el.value;
    const ok = root?.querySelector<HTMLButtonElement>("#hs-del-ok");
    if (ok) ok.disabled = confirmDelete.typed !== confirmDelete.id || !!busy;
    return;
  }
  if (el.matches("[data-hs-purge]") && confirmDelete) { confirmDelete.purge = el.checked; render(); return; }
  const key = el.dataset.hsInput;
  if (!key) return;
  if (key === "s-target") { sForm.target = el.value; render(); return; }
  if (key === "s-id") { sForm.id = el.value.trim().toLowerCase(); sForm.idTouched = true; refreshSiteControls(); return; }
  if (key === "s-note") { sForm.note = el.value; return; }
  if (key === "name") { form.name = el.value; if (!form.idTouched) { form.id = slugifyAppId(form.name); const idEl = root!.querySelector<HTMLInputElement>('[data-hs-input="id"]'); if (idEl) idEl.value = form.id; } }
  else if (key === "id") { form.id = el.value.trim().toLowerCase(); form.idTouched = true; }
  else if (key === "origins") form.origins = el.value;
  else if (key === "url") form.url = el.value;
  if (key === "name" || key === "id" || key === "origins") refreshDeployControls();
}

/** Met à jour l'aide et le bouton sans reconstruire la page (le champ garde le focus). */
function refreshDeployControls() {
  if (!root) return;
  const rd = deployReadiness(hooks.project());
  const exists = apps.some((a) => a.id === form.id), idOk = isValidAppId(form.id), o = parseOrigins(form.origins);
  const hint = root.querySelector<HTMLElement>("#hs-id-hint");
  if (hint) { hint.className = idOk ? "" : "bad"; hint.innerHTML = idOk ? (exists ? `« ${esc(form.id)} » existe déjà : le schéma sera mis à jour, les clés et les données sont conservées.` : `Adresse : <b>${esc(form.id)}</b>.<i>domaine du serveur</i>`) : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre, sans « -- » ni tiret final."; }
  root.querySelector<HTMLInputElement>('[data-hs-input="id"]')?.setAttribute("aria-invalid", String(!idOk));
  const oh = root.querySelector<HTMLElement>("#hs-origins-hint");
  if (oh) { oh.className = o.rejected.length ? "bad" : ""; oh.textContent = o.rejected.length ? `Origine invalide : ${o.rejected.join(", ")} (forme attendue : https://domaine, sans chemin).` : "Sites web autorisés à appeler l’API depuis un navigateur. Une par ligne ; vide = aucune."; }
  const btn = root.querySelector<HTMLButtonElement>("#hs-deploy-btn");
  if (btn) { btn.disabled = !rd.canDeploy || !idOk || o.rejected.length > 0 || !form.name.trim() || !!busy; btn.innerHTML = `${icon("rocket", 16)}${exists ? "Mettre à jour le schéma" : "Déployer"}`; }
}
/** Met à jour l'aide et le bouton du formulaire de publication sans reconstruire la page (le champ garde le focus). */
function refreshSiteControls() {
  if (!root || !sPlan) return;
  const idOk = isValidSiteId(sForm.id), taken = sRows.some((r) => r.id === sForm.id);
  const hint = root.querySelector<HTMLElement>("#hs-sid-hint");
  if (hint) { hint.className = idOk && !taken ? "" : "bad"; hint.innerHTML = taken ? "Ce site existe déjà : choisissez-le dans la liste." : idOk ? `Adresse : <b>${esc(siteUrlOf(sForm.id))}</b>` : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre."; }
  root.querySelector<HTMLInputElement>('[data-hs-input="s-id"]')?.setAttribute("aria-invalid", String(!idOk || taken));
  const btn = root.querySelector<HTMLButtonElement>("#hs-site-btn");
  if (btn) btn.disabled = !(canPublish(sPlan) && idOk && !taken && !busy && canCreateSite(sPlan, sRows));
}
function onSubmit(e: Event) {
  const ab = (e.target as HTMLElement).closest<HTMLElement>("[data-ab-form]");
  if (ab) { e.preventDefault(); backendSubmit(ab.dataset.abForm ?? ""); return; }
  const ec = (e.target as HTMLElement).closest<HTMLElement>("[data-ec-form]");
  if (ec) { e.preventDefault(); cloudSubmit(ec.dataset.ecForm ?? ""); return; }
  const f = (e.target as HTMLElement).closest<HTMLElement>("[data-hs-form]");
  if (!f) return;
  e.preventDefault();
  const kind = f.dataset.hsForm;
  if (kind === "server") void connect();
  else if (kind === "deploy") void deploy();
  else if (kind === "site-publish") void publishSite();
  else if (kind === "delete" && confirmDelete && confirmDelete.typed === confirmDelete.id) {
    const { id, purge } = confirmDelete;
    void act(`delete:${id}`, "Suppression", () => removeApp(connection(), id, purge), () => {
      confirmDelete = null; statuses.delete(id); hooks.toast(`« ${id} » supprimée${purge ? " avec ses données" : " (données conservées)"}.`, "success"); void refresh(true);
    });
  }
}

async function connect() {
  if (busy) return;
  const checked = normalizeServerUrl(form.url || savedServerUrl());
  if (!checked.ok) { conn = "error"; connMessage = checked.reason; render(); return; }
  const token = currentToken();
  if (!token) { conn = "error"; connMessage = "Connectez-vous d’abord à votre compte BERKIOS."; render(); return; }
  busy = "connect"; conn = "checking"; render();
  const candidate: Connection = { baseUrl: checked.url, token };
  try {
    const { apps: n } = await testConnection(candidate);
    saveServerUrl(checked.url);
    form.url = checked.url; conn = "ok"; connMessage = ""; loaded = false;
    hooks.toast(`Connecté à ${hostOf(checked.url)} · ${n} application${n > 1 ? "s" : ""}.`, "success");
    busy = ""; setTab("apps"); render(); await refresh(true);
    return;
  } catch (error) { conn = "error"; connMessage = describeError(error); }
  busy = ""; render();
}

async function deploy() {
  const project = hooks.project();
  const rd = deployReadiness(project);
  const origins = parseOrigins(form.origins);
  if (!rd.canDeploy || !isValidAppId(form.id) || origins.rejected.length || !form.name.trim() || busy) return;
  const spec = backendSpecOf(project);
  const exists = apps.some((a) => a.id === form.id);
  if (exists) {
    await act("deploy", "Mise à jour du schéma", () => updateSchema(connection(), form.id, spec), (r) => {
      hooks.toast(`Schéma de « ${form.id} » mis à jour.${r.warnings?.length ? ` ${r.warnings.length} avertissement(s).` : ""}`, "success"); void refresh(true);
    });
    return;
  }
  await act("deploy", "Déploiement", () => deployApp(connection(), { id: form.id, name: form.name.trim(), project: spec, corsOrigins: origins.origins }), (r) => {
    lastDeploy = r; hooks.toast(`« ${r.id} » est en ligne.`, "success"); void refresh(true);
  });
}

function copy(text: string) {
  const done = () => hooks.toast("Copié dans le presse-papiers.", "success");
  const fallback = () => { const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch { hooks.toast("Copie impossible : sélectionnez le texte à la main.", "error"); } ta.remove(); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
}

async function loadLogs(id: string) {
  logsFor = { id, text: "", loading: true, error: "" }; render();
  try { const text = await appLogs(connection(), id, 300); if (logsFor?.id === id) logsFor = { id, text, loading: false, error: "" }; }
  catch (error) { if (logsFor?.id === id) logsFor = { id, text: "", loading: false, error: describeError(error) }; }
  render();
}

function onClick(e: MouseEvent) {
  const t = e.target as HTMLElement;
  if (backendClick(t)) return;
  if (cloudClick(t)) return;
  const tabBtn = t.closest<HTMLElement>("[data-hs-tab]");
  if (tabBtn) { setTab(tabBtn.dataset.hsTab as Tab); if (tab === "apps" && connection() && !loaded) void refresh(); render(); return; }
  const cp = t.closest<HTMLElement>("[data-hs-copy]");
  if (cp) { copy(cp.dataset.hsCopy ?? ""); return; }
  const appBtn = t.closest<HTMLElement>("[data-hs-app]");
  if (appBtn) {
    const id = appBtn.dataset.id ?? "", what = appBtn.dataset.hsApp;
    if (what === "start" || what === "stop" || what === "restart") {
      const label = { start: "Démarrage", stop: "Arrêt", restart: "Redémarrage" }[what];
      void act(`${what}:${id}`, label, () => controlApp(connection(), id, what), () => { hooks.toast(`« ${id} » : ${label.toLowerCase()} effectué.`, "success"); void refresh(true); });
    } else if (what === "logs") void loadLogs(id);
    else if (what === "delete") { confirmDelete = { id, purge: false, typed: "" }; render(); root?.querySelector<HTMLElement>('[data-focus-key="del"]')?.focus(); }
    else if (what === "update") {
      const spec = backendSpecOf(hooks.project()), rd = deployReadiness(hooks.project());
      if (!rd.canDeploy) { hooks.toast(rd.items.find((i) => i.level === "blocker")?.text ?? "Le projet n’est pas prêt.", "error"); return; }
      void act(`update:${id}`, "Mise à jour du schéma", () => updateSchema(connection(), id, spec), (r) => { hooks.toast(`Schéma de « ${id} » envoyé.${r.warnings?.length ? ` ${r.warnings.length} avertissement(s).` : ""}`, "success"); void refresh(true); });
    }
    return;
  }
  const a = t.closest<HTMLElement>("[data-hs]")?.dataset.hs;
  if (!a) return;
  if (a === "close") hideHostingPage();
  else if (a === "refresh") void refresh();
  else if (a === "sites-refresh") { sLoaded = false; void loadSites(); }
  else if (a === "sites-result-close") { sLast = null; render(); }
  else if (a === "logs-close") { logsFor = null; render(); }
  else if (a === "logs-refresh" && logsFor) void loadLogs(logsFor.id);
  else if (a === "delete-cancel") { confirmDelete = null; render(); }
  else if (a === "result-close") { lastDeploy = null; render(); }
  else if (a === "disconnect") { resetCloud(); resetBackend(); conn = "unknown"; apps = []; statuses = new Map(); loaded = false; lastDeploy = null; sPlan = null; sRows = []; sLoaded = false; sLast = null; hooks.toast("Déconnecté du serveur d’hébergement.", "info"); render(); }
  else if (a === "keys-download" && lastDeploy) {
    const blob = new Blob([keysFileText(lastDeploy, lastDeploy)], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${lastDeploy.id}.cles-berkios.env`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
