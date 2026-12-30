// BERKIOS GRAPHIC Studio — AutoBackend : assistant de création (fenêtre) et onglet « Serveur AutoBackend » de la page Hébergement (v0.7.325).
import {
  CONFLICT_LABELS, ENGINE_LABELS, KIND_INFO, MODE_INFO, accessNotice, amountOf, backendBaseUrl, backendClients, backendConfigOf, backendCreate, backendCreateClient, backendCreateKey, backendCreateUser, backendDelete, backendDeleteUser,
  backendGet, backendIdFor, backendKeys, backendList, backendOffers, backendPublishModels, backendRequestPlan, backendRevokeKey, backendSettings, backendUsage, backendUsers, clientEnvText, draftProblems, fmtDb, fmtMoney, fmtSize,
  modelsOf, newDraft, planById, plansOf, type BackendClient, type BackendKey, type BackendKind, type BackendMode, type BackendOffers, type BackendRow, type BackendUsage, type BackendUser, type BackendView, type WizardDraft,
} from "./autobackend.ts";
import { describeError, type Connection } from "./hosting.ts";
import type { ProjectBackend } from "./model/project.ts";
import { esc, icon } from "./ui-kit.ts";

export interface BackendCtx {
  connection(): Connection | null;
  toast(message: string, kind?: "info" | "error" | "success"): void;
  rerender(): void;
  project(): Record<string, unknown>;
  /** Enregistre (ou retire) le serveur relié au projet. */
  setBackend(b: ProjectBackend | null): void;
  openAccount(): void;
}
let ctx: BackendCtx;
export function initBackendView(c: BackendCtx) { ctx = c; }

let offers: BackendOffers | null = null;
let rows: BackendRow[] = [];
let cur: BackendView | null = null;
let usage: BackendUsage | null = null;
let keys: BackendKey[] = [];
let users: BackendUser[] = [];
let clients: BackendClient[] = [];
let loadedFor = "";
let error = "";
let busy = "";
let newKey: { name: string; key: string } | null = null;
let confirmDel = "";
const edit = { mode: "direct" as BackendMode, connection: { pingIntervalMs: 15000, timeoutMs: 8000, failuresBeforeOffline: 2, autoSwitch: true }, sync: { intervalMs: 30000, batchSize: 200, retryMs: 10000, conflict: "last-write-wins" as ProjectBackend["sync"]["conflict"] } };
const pay = { plan: "", billing: "monthly" as "monthly" | "yearly", reference: "", phone: "" };
const keyForm = { name: "", role: "write" as BackendKey["role"] };
const userForm = { email: "", password: "", role: "user", client: "", name: "" };
const clientForm = { name: "", adminEmail: "", adminPassword: "" };

const proj = () => ctx.project() as { name?: string; backend?: ProjectBackend; dataModels?: unknown[]; dataRelations?: unknown[] };
const currentId = () => proj().backend?.id ?? "";

export function resetBackend() { offers = null; rows = []; cur = null; usage = null; keys = []; users = []; clients = []; loadedFor = ""; error = ""; busy = ""; newKey = null; confirmDel = ""; }

export async function enterBackend() {
  const c = ctx.connection(); if (!c) return;
  try {
    if (!offers) offers = await backendOffers(c);
    rows = await backendList(c); error = "";
  } catch (e) { error = describeError(e); }
  const id = currentId();
  if (id && loadedFor !== id) await loadCurrent(id);
  ctx.rerender();
}
async function loadCurrent(id: string) {
  const c = ctx.connection(); if (!c) return;
  try {
    cur = await backendGet(c, id); loadedFor = id; error = "";
    edit.mode = cur.mode; edit.connection = { ...cur.config.connection }; edit.sync = { ...cur.config.sync };
    if (!pay.plan) pay.plan = cur.plan;
    keys = await backendKeys(c, id).catch(() => []);
    usage = null; users = []; clients = [];
    if (cur.provisioned && cur.access.state !== "expired") {
      usage = await backendUsage(c, id).catch(() => null);
      users = await backendUsers(c, id).catch(() => []);
      if (cur.kind === "saas") clients = await backendClients(c, id).catch(() => []);
    }
  } catch (e) {
    error = describeError(e); cur = null; loadedFor = "";
    if (/introuvable/i.test(error)) { error = "Le serveur relié à ce projet n'existe plus sur votre compte."; }
  }
}
async function act<T>(key: string, run: () => Promise<T>, after?: (r: T) => void | Promise<void>) {
  if (busy) return; busy = key; ctx.rerender();
  try { const r = await run(); await after?.(r); } catch (e) { ctx.toast(describeError(e), "error"); }
  busy = ""; ctx.rerender();
}

// ───────────── Champs communs : mode et connection_manager ─────────────
interface ModeState { mode: BackendMode; connection: ProjectBackend["connection"]; sync: ProjectBackend["sync"] }
function modeFields(s: ModeState, p: string): string {
  const radios = (Object.keys(MODE_INFO) as BackendMode[]).map((m) => `<label class="ab-choice ${s.mode === m ? "on" : ""}"><input type="radio" name="${p}-mode" value="${m}" data-ab-input="${p}.mode" ${s.mode === m ? "checked" : ""}><span><b>${esc(MODE_INFO[m].label)}</b><small>${esc(MODE_INFO[m].text)}</small></span></label>`).join("");
  const num = (key: string, label: string, v: number, hint: string) => `<label class="ab-num">${esc(label)}<input type="number" inputmode="numeric" data-ab-input="${p}.${key}" value="${v}"><small>${esc(hint)}</small></label>`;
  const conn = s.mode === "dual" ? `<fieldset class="ab-fs"><legend>connection_manager (bascule en ligne / hors ligne)</legend>
      <div class="ab-grid">${num("ping", "Vérification (ms)", s.connection.pingIntervalMs, "Délai entre deux tests du serveur")}${num("timeout", "Délai d'attente (ms)", s.connection.timeoutMs, "Au-delà, le test échoue")}${num("fails", "Échecs avant bascule", s.connection.failuresBeforeOffline, "Passe en hors ligne après N échecs")}</div>
      <label class="ab-check"><input type="checkbox" data-ab-input="${p}.auto" ${s.connection.autoSwitch ? "checked" : ""}> Basculer automatiquement (sinon l'application propose la bascule)</label></fieldset>` : "";
  const sync = s.mode !== "direct" ? `<fieldset class="ab-fs"><legend>Synchronisation</legend>
      <div class="ab-grid">${num("syncint", "Synchroniser toutes les (ms)", s.sync.intervalMs, "En ligne, la file d'envoi est vidée à cette cadence")}${num("batch", "Taille d'un lot", s.sync.batchSize, "Opérations envoyées par requête (10 à 200)")}${num("retry", "Nouvel essai après (ms)", s.sync.retryMs, "Après un échec d'envoi")}</div>
      <label class="ab-num">En cas de conflit<select data-ab-input="${p}.conflict">${(Object.keys(CONFLICT_LABELS) as Array<ProjectBackend["sync"]["conflict"]>).map((k) => `<option value="${k}" ${s.sync.conflict === k ? "selected" : ""}>${esc(CONFLICT_LABELS[k])}</option>`).join("")}</select></label>
      <p class="ab-hint">Le serveur fournit déjà les routes de synchronisation (<code>_changes</code>, <code>_sync</code>, suppressions conservées 90 jours). Le moteur de résolution fine des conflits arrive dans une prochaine version ; pour l'instant la règle choisie est enregistrée avec votre projet.</p></fieldset>` : "";
  return `<div class="ab-choices" role="radiogroup" aria-label="Mode de l'application">${radios}</div>${conn}${sync}`;
}
function applyModeInput(s: ModeState, key: string, el: HTMLInputElement | HTMLSelectElement): boolean {
  const n = (min: number, max: number, d: number) => { const v = Math.trunc(Number(el.value)); return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d; };
  if (key === "mode") { s.mode = el.value as BackendMode; return true; }
  if (key === "ping") s.connection.pingIntervalMs = n(2000, 600000, 15000);
  else if (key === "timeout") s.connection.timeoutMs = n(1000, 120000, 8000);
  else if (key === "fails") s.connection.failuresBeforeOffline = n(1, 20, 2);
  else if (key === "auto") s.connection.autoSwitch = (el as HTMLInputElement).checked;
  else if (key === "syncint") s.sync.intervalMs = n(2000, 3600000, 30000);
  else if (key === "batch") s.sync.batchSize = n(10, 200, 200);
  else if (key === "retry") s.sync.retryMs = n(1000, 600000, 10000);
  else if (key === "conflict") s.sync.conflict = el.value as ProjectBackend["sync"]["conflict"];
  return false; // pas de rendu complet : on garde le focus de la zone de saisie
}

// ───────────── Assistant de création ─────────────
const STEPS = ["Serveur", "Application", "Données", "Mode", "Paiement"];
let wz: { draft: WizardDraft; step: number; busy: boolean; error: string; done: { id: string; amountCents: number; requestId: string; plan: string } | null } | null = null;
let wzEl: HTMLElement | null = null;

export function openBackendWizard() {
  if (wzEl) return;
  wz = { draft: newDraft(String(proj().name ?? "")), step: 0, busy: false, error: "", done: null };
  wzEl = document.createElement("div"); wzEl.className = "ab-wizard"; wzEl.setAttribute("role", "dialog"); wzEl.setAttribute("aria-modal", "true"); wzEl.setAttribute("aria-labelledby", "ab-wz-title");
  document.body.appendChild(wzEl);
  wzEl.addEventListener("click", wzClick); wzEl.addEventListener("input", wzInput); wzEl.addEventListener("change", wzInput);
  document.addEventListener("keydown", wzKey);
  void (async () => { const c = ctx.connection(); if (c) { try { if (!offers) offers = await backendOffers(c); rows = await backendList(c); } catch (e) { if (wz) wz.error = describeError(e); } } wzRender(); })();
  wzRender();
}
function closeWizard() { document.removeEventListener("keydown", wzKey); wzEl?.remove(); wzEl = null; wz = null; ctx.rerender(); }
function wzKey(e: KeyboardEvent) { if (e.key === "Escape" && wz && !wz.busy) closeWizard(); }

function wzRender() {
  if (!wzEl || !wz) return;
  const d = wz.draft, c = ctx.connection();
  const stepper = `<ol class="ab-steps" aria-label="Étapes">${STEPS.map((s, i) => `<li class="${i === wz!.step ? "cur" : i < wz!.step ? "done" : ""}" ${i === wz!.step ? 'aria-current="step"' : ""}><i>${i < wz!.step ? "✓" : i + 1}</i><span>${s}</span></li>`).join("")}</ol>`;
  let body = "";
  if (wz.done) {
    const r = wz.done;
    body = `<div class="ab-done"><div class="ab-ok">${icon("check", 30)}</div><h3>Serveur « ${esc(d.name)} » préparé</h3>
      <p>Demande <b>${esc(r.requestId)}</b> envoyée : montant à régler <b>${esc(fmtMoney(r.amountCents))}</b> (${esc(planById(offers, r.plan)?.label ?? r.plan)}, ${d.billing === "yearly" ? "annuel" : "mensuel"}).</p>
      <p>Dès que l'administration valide votre paiement, AutoBackend crée la base PostgreSQL <code>ab_${esc(d.id.replace(/-/g, "_"))}</code> et vos routes. Suivez l'état dans <b>Déploiements → Hébergement → Serveur AutoBackend</b>.</p>
      <p class="ab-hint">Adresse de l'API : <code>${esc(backendBaseUrl(d.id))}/v1/…</code></p></div>`;
  } else if (!c) {
    body = `<div class="ab-empty">${icon("server", 28)}<h3>Connexion à votre compte requise</h3><p>Les applications client-serveur sont hébergées sur les serveurs BERKIOS : connectez-vous à votre compte BERKIOS pour créer le serveur.</p><button type="button" class="ab-btn primary" data-ab-wz="account">Se connecter</button></div>`;
  } else if (wz.step === 0) {
    const eng = ["postgres", "mysql", "mongodb"].map((e) => { const ok = e === "postgres"; return `<label class="ab-choice ${d.engine === e ? "on" : ""} ${ok ? "" : "off"}"><input type="radio" name="ab-engine" value="${e}" data-ab-wz-input="engine" ${d.engine === e ? "checked" : ""} ${ok ? "" : "disabled"}><span><b>${esc(ENGINE_LABELS[e])}</b><small>${ok ? "Disponible" : "Bientôt disponible"}</small></span></label>`; }).join("");
    const idOk = !draftProblems({ ...d, plan: d.plan }, offers, rows.map((r) => r.id)).some((p) => /Identifiant|existe déjà/.test(p));
    body = `<label class="ab-field">Nom du serveur<input type="text" maxlength="80" data-ab-wz-input="name" value="${esc(d.name)}" autocomplete="off" autofocus></label>
      <label class="ab-field">Identifiant<input type="text" maxlength="40" spellcheck="false" autocomplete="off" data-ab-wz-input="id" value="${esc(d.id)}" aria-invalid="${!idOk}"><small class="${idOk ? "" : "bad"}">${idOk ? `Adresse de l'API : ${esc(backendBaseUrl(d.id))}` : "3 à 40 caractères (minuscules, chiffres, tirets), commençant par une lettre ; unique."}</small></label>
      <div class="ab-label">Type de base de données</div><div class="ab-choices" role="radiogroup" aria-label="Type de base de données">${eng}</div>`;
  } else if (wz.step === 1) {
    const kinds = (Object.keys(KIND_INFO) as BackendKind[]).map((k) => `<label class="ab-choice ${d.kind === k ? "on" : ""}"><input type="radio" name="ab-kind" value="${k}" data-ab-wz-input="kind" ${d.kind === k ? "checked" : ""}><span><b>${esc(KIND_INFO[k].label)}</b><small>${esc(KIND_INFO[k].text)}</small></span></label>`).join("");
    const plans = plansOf(offers, d.kind).map((p) => `<label class="ab-plan ${d.plan === p.id ? "on" : ""}"><input type="radio" name="ab-plan" value="${p.id}" data-ab-wz-input="plan" ${d.plan === p.id ? "checked" : ""}><b>${p.limit.toLocaleString("fr-FR")} ${esc(KIND_INFO[p.kind].unit)}</b><span>${esc(fmtMoney(p.price * 100))} / mois</span><small>Base jusqu'à ${esc(fmtDb(p.dbMb))}</small></label>`).join("");
    const p = planById(offers, d.plan);
    body = `<div class="ab-choices" role="radiogroup" aria-label="Type d'application">${kinds}</div>
      <div class="ab-label">${d.kind === "saas" ? "Nombre de clients" : "Nombre d'utilisateurs"}</div><div class="ab-plans" role="radiogroup">${plans}</div>
      <div class="ab-label">Facturation</div><div class="ab-seg" role="radiogroup" aria-label="Facturation">
        ${(["monthly", "yearly"] as const).map((b) => `<label class="${d.billing === b ? "on" : ""}"><input type="radio" name="ab-billing" value="${b}" data-ab-wz-input="billing" ${d.billing === b ? "checked" : ""}>${b === "monthly" ? "Mensuel" : "Annuel (−20 %)"}</label>`).join("")}</div>
      <p class="ab-total">Tarif fixe : <b>${esc(fmtMoney(amountOf(p, d.billing)))}</b> ${d.billing === "yearly" ? "pour 12 mois" : "pour 1 mois"}${p ? ` — ${esc(p.label)}` : ""}</p>`;
  } else if (wz.step === 2) {
    const { models } = modelsOf(proj());
    body = `<p>Les <b>modèles</b> sont les tables de votre base. AutoBackend crée la base puis <b>génère les routes REST</b> de chaque modèle (liste, lecture, création, modification, suppression, filtres, tri, pagination), consommées par l'application cliente.</p>
      ${models.length ? `<ul class="ab-list">${(models as Array<{ name?: string; fields?: unknown[] }>).slice(0, 12).map((m) => `<li><b>${esc(m?.name || "sans nom")}</b><small>${Array.isArray(m?.fields) ? m.fields.length : 0} champ(s)</small></li>`).join("")}</ul><p class="ab-hint">Ces ${models.length} modèle(s) seront créés avec le serveur. Vous pourrez les modifier ensuite et les republier (ajouts de tables et de champs sans perte de données).</p>`
        : `<div class="ab-note">Votre projet n'a pas encore de modèle. Créez-en dans <b>Sources de données</b> après cet assistant, puis publiez-les depuis <b>Hébergement → Serveur AutoBackend</b> : la base et les routes se mettent à jour.</div>`}`;
  } else if (wz.step === 3) {
    body = modeFields({ mode: d.mode, connection: d.connection, sync: d.sync }, "wz");
  } else {
    const p = planById(offers, d.plan), problems = draftProblems(d, offers, rows.map((r) => r.id));
    body = `<dl class="ab-sum"><dt>Serveur</dt><dd>${esc(d.name)} <small>(${esc(d.id)})</small></dd><dt>Base de données</dt><dd>${esc(ENGINE_LABELS[d.engine])}</dd>
      <dt>Application</dt><dd>${esc(KIND_INFO[d.kind].label)} — ${p ? `${p.limit.toLocaleString("fr-FR")} ${esc(KIND_INFO[d.kind].unit)}` : ""}</dd><dt>Mode</dt><dd>${esc(MODE_INFO[d.mode].label)}</dd>
      <dt>Tarif</dt><dd><b>${esc(fmtMoney(amountOf(p, d.billing)))}</b> ${d.billing === "yearly" ? "/ an" : "/ mois"}</dd></dl>
      <div class="ab-note">Le paiement est validé par l'administration BERKIOS ; la base est créée à ce moment. Indiquez, si vous l'avez déjà, la référence de votre paiement.</div>
      <div class="ab-grid"><label class="ab-field">Référence du paiement (facultatif)<input type="text" maxlength="120" data-ab-wz-input="reference" value="${esc(d.reference)}"></label><label class="ab-field">Téléphone (facultatif)<input type="tel" maxlength="40" data-ab-wz-input="phone" value="${esc(d.phone)}"></label></div>
      ${problems.length ? `<ul class="ab-problems" role="alert">${problems.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
  }
  const problems = draftProblems(d, offers, rows.map((r) => r.id));
  const stepProblem = wz.step === 0 ? problems.filter((p) => /Nom|Identifiant|existe|PostgreSQL/.test(p)) : wz.step === 1 ? problems.filter((p) => /Choisissez/.test(p)) : [];
  const nav = wz.done ? `<button type="button" class="ab-btn primary" data-ab-wz="close">Terminer</button>`
    : `<button type="button" class="ab-btn" data-ab-wz="${wz.step === 0 ? "close" : "back"}" ${wz.busy ? "disabled" : ""}>${wz.step === 0 ? "Annuler" : "Retour"}</button>
       ${wz.step < STEPS.length - 1 ? `<button type="button" class="ab-btn primary" data-ab-wz="next" ${stepProblem.length || !c ? "disabled" : ""}>Continuer</button>` : `<button type="button" class="ab-btn primary" data-ab-wz="create" ${problems.length || wz.busy || !c ? "disabled" : ""}>${wz.busy ? "Création…" : "Créer le serveur"}</button>`}`;
  const focus = (document.activeElement as HTMLElement | null)?.dataset;
  const key = focus?.abWzInput ?? focus?.abInput;
  wzEl.innerHTML = `<div class="ab-card"><header><span class="ab-logo">${icon("server", 22)}</span><div><h2 id="ab-wz-title">Créer le serveur de l'application</h2><p>AutoBackend héberge votre base de données et génère vos routes d'API.</p></div>${wz.done ? "" : `<button type="button" class="ab-x" data-ab-wz="close" aria-label="Fermer" ${wz.busy ? "disabled" : ""}>✕</button>`}</header>
    ${wz.done ? "" : stepper}<div class="ab-body">${wz.error ? `<div class="ab-alert" role="alert">${esc(wz.error)}</div>` : ""}${body}</div><footer>${nav}</footer></div>`;
  if (key) { const el = wzEl.querySelector<HTMLInputElement>(`[data-ab-wz-input="${key}"],[data-ab-input="${key}"]`); if (el && el.type !== "radio" && el.type !== "checkbox") { el.focus({ preventScroll: true }); try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* type sans sélection */ } } }
}
function wzInput(e: Event) {
  if (!wz) return;
  const el = e.target as HTMLInputElement, d = wz.draft;
  const k = el.dataset.abWzInput, mk = el.dataset.abInput;
  if (mk) { if (e.type === "change" || el.type === "radio" || el.type === "checkbox") { const redraw = applyModeInput(d as ModeState, mk.replace(/^wz\./, ""), el); if (redraw) wzRender(); } else applyModeInput(d as ModeState, mk.replace(/^wz\./, ""), el); return; }
  if (!k) return;
  if (k === "name") { d.name = el.value; if (!d.idTouched) d.id = backendIdFor(el.value); wzRender(); }
  else if (k === "id") { d.id = el.value.toLowerCase(); d.idTouched = true; wzRender(); }
  else if (k === "engine") d.engine = el.value;
  else if (k === "kind") { d.kind = el.value as BackendKind; d.plan = plansOf(offers, d.kind)[0]?.id ?? d.plan; wzRender(); }
  else if (k === "plan") { d.plan = el.value; wzRender(); }
  else if (k === "billing") { d.billing = el.value as "monthly" | "yearly"; wzRender(); }
  else if (k === "reference") d.reference = el.value;
  else if (k === "phone") d.phone = el.value;
}
function wzClick(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-ab-wz]")?.dataset.abWz;
  if (!a || !wz) return;
  if (a === "close") closeWizard();
  else if (a === "account") { closeWizard(); ctx.openAccount(); }
  else if (a === "back") { wz.step = Math.max(0, wz.step - 1); wz.error = ""; wzRender(); }
  else if (a === "next") { wz.step = Math.min(STEPS.length - 1, wz.step + 1); wz.error = ""; wzRender(); }
  else if (a === "create") void wzCreate();
}
async function wzCreate() {
  const c = ctx.connection(); if (!wz || !c || wz.busy) return;
  const d = wz.draft; if (draftProblems(d, offers, rows.map((r) => r.id)).length) return;
  wz.busy = true; wz.error = ""; wzRender();
  try {
    const { models, relations } = modelsOf(proj());
    const r = await backendCreate(c, { id: d.id, name: d.name.trim(), plan: d.plan, billing: d.billing, mode: d.mode, config: { connection: d.connection, sync: d.sync }, models, relations, reference: d.reference.trim(), phone: d.phone.trim() });
    ctx.setBackend(backendConfigOf(d)); loadedFor = ""; cur = null;
    wz.done = { id: d.id, amountCents: r.request.amountCents, requestId: r.request.id, plan: d.plan };
    ctx.toast(`Serveur « ${d.name.trim()} » créé : en attente de validation du paiement.`, "success");
  } catch (error2) { wz.error = describeError(error2); }
  if (wz) wz.busy = false; wzRender();
}

// ───────────── Onglet « Serveur AutoBackend » ─────────────
export function backendHtml(): string {
  const c = ctx.connection();
  const head = `<div class="hs-head"><div><h1>Serveur AutoBackend</h1><p>Le serveur de votre application client-serveur : base PostgreSQL, routes d'API, utilisateurs et synchronisation, hébergés par BERKIOS.</p></div><button type="button" class="hs-btn" data-ab="refresh" ${busy ? "disabled" : ""}>${icon("refresh", 15)}Actualiser</button></div>`;
  if (!c) return `${head}<div class="hs-empty">${icon("server", 28)}<h2>Connexion requise</h2><p>Connectez-vous à votre compte BERKIOS pour créer ou gérer le serveur de ce projet.</p><button type="button" class="hs-btn primary" data-ab="account">Se connecter</button></div>`;
  const id = currentId();
  const err = error ? `<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(error)}</span></div>` : "";
  if (!id) {
    const others = rows.length ? `<section class="hs-panel"><h2>Serveurs de votre compte</h2><ul class="hs-models">${rows.map((r) => `<li><b>${esc(r.name)}</b><small>${esc(r.id)} · ${esc(MODE_INFO[r.mode]?.label ?? r.mode)} · ${esc(r.access.state === "pending" ? "en attente de paiement" : r.access.state)}</small><button type="button" class="hs-btn" data-ab="link" data-id="${esc(r.id)}">Relier à ce projet</button></li>`).join("")}</ul></section>` : "";
    return `${head}${err}<div class="hs-empty">${icon("server", 28)}<h2>Ce projet n'a pas encore de serveur</h2><p>Une application client-serveur est toujours hébergée par AutoBackend : choisissez la base, le nombre d'utilisateurs ou de clients, le mode (direct, hors ligne d'abord, double mode) et le tarif.</p><button type="button" class="hs-btn primary" data-ab="wizard">${icon("rocket", 16)}Créer le serveur</button></div>${others}`;
  }
  if (!cur) return `${head}${err}<p class="hs-note" role="status">${busy || !error ? "Chargement…" : ""}</p>`;
  const b = cur, n = accessNotice(b), p = planById(offers, b.plan);
  const notice = n ? `<div class="hs-alert ${n.kind === "bad" ? "bad" : n.kind === "warn" ? "warn" : "ok"}" role="status">${icon(n.kind === "info" ? "check" : "alert", 18)}<span>${esc(n.text)}</span></div>` : "";
  const stateLabel = { pending: "En attente de paiement", active: "Actif", grace: "Lecture seule", expired: "Hors ligne" }[b.access.state];
  const unit = KIND_INFO[b.kind].unit;
  const use = usage && usage.provisioned ? `<p class="hs-note">${usage.used ?? 0} / ${usage.limit} ${esc(unit)} · base de données ${esc(fmtSize(usage.dbBytes ?? 0))} sur ${esc(fmtSize(usage.dbLimitBytes ?? 0))}.</p>` : "";
  const status = `<section class="hs-panel" aria-labelledby="ab-st"><h2 id="ab-st">${esc(b.name)} <small>${esc(b.id)}</small></h2>
    <p class="hs-note"><b>${esc(stateLabel)}</b> · ${esc(ENGINE_LABELS[b.engine] ?? b.engine)} · ${esc(b.label)} (${b.limit.toLocaleString("fr-FR")} ${esc(unit)})${b.access.expiresAt ? ` · jusqu'au ${esc(b.access.expiresAt.slice(0, 10))}` : ""}</p>${use}
    <p class="hs-note">Adresse de l'API : <code>${esc(backendBaseUrl(b.id))}/v1/&lt;ressource&gt;</code> <button type="button" class="hs-btn" data-hs-copy="${esc(backendBaseUrl(b.id))}">Copier</button></p>
    <form data-ab-form="pay" class="ab-inline" novalidate><label class="hs-field">Offre<select data-ab-input="pay.plan">${(offers?.plans ?? []).filter((x) => x.kind === b.kind).map((x) => `<option value="${esc(x.id)}" ${pay.plan === x.id ? "selected" : ""}>${esc(x.label)} — ${esc(fmtMoney(x.price * 100))}/mois</option>`).join("")}</select></label>
      <label class="hs-field">Facturation<select data-ab-input="pay.billing"><option value="monthly" ${pay.billing === "monthly" ? "selected" : ""}>Mensuel</option><option value="yearly" ${pay.billing === "yearly" ? "selected" : ""}>Annuel (−20 %)</option></select></label>
      <label class="hs-field">Référence de paiement<input type="text" maxlength="120" data-ab-input="pay.reference" value="${esc(pay.reference)}"></label>
      <label class="hs-field">Téléphone<input type="tel" maxlength="40" data-ab-input="pay.phone" value="${esc(pay.phone)}"></label>
      <button type="submit" class="hs-btn primary" ${busy ? "disabled" : ""}>${b.access.state === "pending" ? "Envoyer la demande" : "Renouveler / changer d'offre"} · ${esc(fmtMoney(amountOf(planById(offers, pay.plan || b.plan) ?? p, pay.billing)))}</button></form>
    ${b.pending ? `<p class="hs-note">Demande <b>${esc(b.pending.id)}</b> en attente : ${esc(fmtMoney(b.pending.amountCents))}${b.pending.reference ? ` · réf. ${esc(b.pending.reference)}` : ""}.</p>` : ""}</section>`;
  const { models, relations } = modelsOf(proj());
  const ready = b.provisioned && b.access.state === "active";
  const data = `<section class="hs-panel" aria-labelledby="ab-dt"><h2 id="ab-dt">Données et routes</h2>
    <p class="hs-note">${models.length} modèle(s) dans le projet · ${b.models.length} publié(s) sur le serveur. Chaque modèle devient une route <code>/v1/&lt;nom&gt;</code>. La publication ajoute les tables et les champs manquants, sans jamais supprimer de données.</p>
    <button type="button" class="hs-btn primary" data-ab="publish" ${!ready || !models.length || busy ? "disabled" : ""}>${icon("rocket", 16)}${busy === "publish" ? "Publication…" : "Publier les modèles"}</button>
    ${!ready ? `<p class="hs-note">La publication sera possible dès que le serveur est actif.</p>` : !models.length ? `<p class="hs-note">Créez d'abord des modèles dans « Sources de données ».</p>` : ""}
    ${b.models.length && JSON.stringify(b.models) !== JSON.stringify(models) ? `<p class="hs-note warn">Le projet a changé depuis la dernière publication.</p>` : ""}<span hidden>${relations.length}</span></section>`;
  const mode = `<section class="hs-panel" aria-labelledby="ab-md"><h2 id="ab-md">Mode et connection_manager</h2><form data-ab-form="mode" novalidate>${modeFields(edit, "ed")}<button type="submit" class="hs-btn primary" ${busy ? "disabled" : ""}>Enregistrer le mode</button></form></section>`;
  const nk = newKey ? `<div class="hs-result" role="status"><div class="hs-result-head">${icon("check", 20)}<div><h2>Clé « ${esc(newKey.name)} » créée</h2><p class="hs-note">Copiez-la maintenant : elle ne sera plus affichée.</p></div></div><code class="ab-key">${esc(newKey.key)}</code>
      <div class="ab-row"><button type="button" class="hs-btn" data-hs-copy="${esc(newKey.key)}">Copier la clé</button><button type="button" class="hs-btn" data-ab="env">Télécharger le fichier d'environnement</button><button type="button" class="hs-btn" data-ab="key-close">Fermer</button></div></div>` : "";
  const access = `<section class="hs-panel" aria-labelledby="ab-ky"><h2 id="ab-ky">Clés d'API</h2>${nk}
    <p class="hs-note">Une clé permet à l'application cliente (ou à un script) d'appeler les routes. <b>Lecture</b> : consulter · <b>Écriture</b> : consulter et modifier · <b>Admin</b> : en plus, gérer utilisateurs et clients.</p>
    <ul class="hs-models">${keys.map((k) => `<li><b>${esc(k.name)}</b><small>${esc(k.prefix)}… · ${esc({ read: "lecture", write: "écriture", admin: "admin" }[k.role])}${k.lastUsed ? ` · utilisée le ${esc(k.lastUsed.slice(0, 10))}` : " · jamais utilisée"}</small><button type="button" class="hs-btn danger" data-ab="key-revoke" data-id="${esc(k.id)}">Révoquer</button></li>`).join("") || `<li><small>Aucune clé.</small></li>`}</ul>
    <form data-ab-form="key" class="ab-inline" novalidate><label class="hs-field">Nom<input type="text" maxlength="60" data-ab-input="key.name" value="${esc(keyForm.name)}" placeholder="ex. application mobile"></label>
      <label class="hs-field">Droits<select data-ab-input="key.role">${(["read", "write", "admin"] as const).map((r) => `<option value="${r}" ${keyForm.role === r ? "selected" : ""}>${{ read: "Lecture", write: "Écriture", admin: "Admin" }[r]}</option>`).join("")}</select></label>
      <button type="submit" class="hs-btn" ${busy || !keyForm.name.trim() || !b.provisioned ? "disabled" : ""}>Créer une clé</button></form></section>`;
  const members = b.kind === "saas"
    ? `<section class="hs-panel" aria-labelledby="ab-cl"><h2 id="ab-cl">Clients <small>${clients.length} / ${b.limit}</small></h2>
        <ul class="hs-models">${clients.map((x) => `<li><b>${esc(x.name)}</b><small>${esc(x.id)}${x.active ? "" : " · désactivé"}</small></li>`).join("") || `<li><small>Aucun client.</small></li>`}</ul>
        <form data-ab-form="client" class="ab-inline" novalidate><label class="hs-field">Nom du client<input type="text" maxlength="80" data-ab-input="client.name" value="${esc(clientForm.name)}"></label>
          <label class="hs-field">E-mail de son administrateur<input type="email" data-ab-input="client.email" value="${esc(clientForm.adminEmail)}"></label><label class="hs-field">Mot de passe (8 caractères min.)<input type="password" autocomplete="new-password" data-ab-input="client.pw" value="${esc(clientForm.adminPassword)}"></label>
          <button type="submit" class="hs-btn" ${busy || !clientForm.name.trim() || !ready || clients.length >= b.limit ? "disabled" : ""}>Ajouter le client</button></form></section>`
    : `<section class="hs-panel" aria-labelledby="ab-us"><h2 id="ab-us">Utilisateurs <small>${users.length} / ${b.limit}</small></h2>
        <ul class="hs-models">${users.map((x) => `<li><b>${esc(x.email)}</b><small>${esc(x.role)}${x.active ? "" : " · désactivé"}</small><button type="button" class="hs-btn danger" data-ab="user-del" data-id="${esc(x.id)}">Supprimer</button></li>`).join("") || `<li><small>Aucun utilisateur.</small></li>`}</ul>
        <form data-ab-form="user" class="ab-inline" novalidate><label class="hs-field">E-mail<input type="email" data-ab-input="user.email" value="${esc(userForm.email)}"></label><label class="hs-field">Mot de passe (8 caractères min.)<input type="password" autocomplete="new-password" data-ab-input="user.pw" value="${esc(userForm.password)}"></label>
          <label class="hs-field">Rôle<select data-ab-input="user.role">${["user", "admin", "readonly"].map((r) => `<option value="${r}" ${userForm.role === r ? "selected" : ""}>${{ user: "Utilisateur", admin: "Administrateur", readonly: "Lecture seule" }[r]}</option>`).join("")}</select></label>
          <button type="submit" class="hs-btn" ${busy || !ready || users.length >= b.limit || userForm.password.length < 8 || !userForm.email.includes("@") ? "disabled" : ""}>Ajouter l'utilisateur</button></form></section>`;
  const danger = `<section class="hs-panel" aria-labelledby="ab-dg"><h2 id="ab-dg">Zone sensible</h2><div class="ab-row">
      <button type="button" class="hs-btn" data-ab="unlink">Délier ce projet du serveur</button>
      ${confirmDel === b.id ? `<span class="hs-note">Supprimer définitivement la base et ses données ?</span><button type="button" class="hs-btn danger solid" data-ab="delete-yes">Oui, tout supprimer</button><button type="button" class="hs-btn" data-ab="delete-no">Annuler</button>` : `<button type="button" class="hs-btn danger" data-ab="delete">Supprimer le serveur et ses données</button>`}</div></section>`;
  return `${head}${err}${notice}<div class="hs-two">${status}${data}</div>${mode}<div class="hs-two">${access}${members}</div>${danger}`;
}

export function backendInput(el: HTMLElement): boolean {
  const key = (el as HTMLElement).dataset.abInput; if (!key) return false;
  const i = el as HTMLInputElement, [g, k] = key.split(".");
  if (g === "ed") return applyModeInput(edit, k, i) ? (ctx.rerender(), true) : true;
  if (g === "pay") { if (k === "plan") pay.plan = i.value; else if (k === "billing") pay.billing = i.value as "monthly" | "yearly"; else if (k === "reference") pay.reference = i.value; else if (k === "phone") pay.phone = i.value; if (k === "plan" || k === "billing") ctx.rerender(); return true; }
  if (g === "key") { if (k === "name") keyForm.name = i.value; else keyForm.role = i.value as BackendKey["role"]; if (k === "name") { const btn = i.closest("form")?.querySelector<HTMLButtonElement>("button[type=submit]"); if (btn) btn.disabled = !i.value.trim(); } return true; }
  if (g === "user") { if (k === "email") userForm.email = i.value; else if (k === "pw") userForm.password = i.value; else userForm.role = i.value; return true; }
  if (g === "client") { if (k === "name") clientForm.name = i.value; else if (k === "email") clientForm.adminEmail = i.value; else clientForm.adminPassword = i.value; return true; }
  return false;
}

export function backendSubmit(kind: string): boolean {
  const c = ctx.connection(), id = currentId(); if (!c || !id) return false;
  if (kind === "pay") { void act("pay", () => backendRequestPlan(c, id, { plan: pay.plan || cur!.plan, billing: pay.billing, reference: pay.reference.trim(), phone: pay.phone.trim() }), async (r) => { ctx.toast(`Demande ${r.id} envoyée : ${fmtMoney(r.amountCents)} à régler.`, "success"); await loadCurrent(id); }); return true; }
  if (kind === "mode") { void act("mode", () => backendSettings(c, id, { mode: edit.mode, config: { connection: edit.connection, sync: edit.sync } }), async (v) => { cur = v; ctx.setBackend({ ...(proj().backend as ProjectBackend), mode: v.mode, connection: v.config.connection, sync: v.config.sync }); ctx.toast("Mode enregistré.", "success"); }); return true; }
  if (kind === "key") { void act("key", () => backendCreateKey(c, id, keyForm.name.trim(), keyForm.role), async (r) => { newKey = { name: r.name, key: r.key }; keyForm.name = ""; keys = await backendKeys(c, id); }); return true; }
  if (kind === "user") { void act("user", () => backendCreateUser(c, id, { email: userForm.email.trim(), password: userForm.password, role: userForm.role }), async () => { userForm.email = ""; userForm.password = ""; users = await backendUsers(c, id); usage = await backendUsage(c, id).catch(() => usage); ctx.toast("Utilisateur ajouté.", "success"); }); return true; }
  if (kind === "client") { void act("client", () => backendCreateClient(c, id, { name: clientForm.name.trim(), ...(clientForm.adminEmail.trim() ? { adminEmail: clientForm.adminEmail.trim(), adminPassword: clientForm.adminPassword } : {}) }), async () => { clientForm.name = ""; clientForm.adminEmail = ""; clientForm.adminPassword = ""; clients = await backendClients(c, id); usage = await backendUsage(c, id).catch(() => usage); ctx.toast("Client ajouté.", "success"); }); return true; }
  return false;
}

export function backendClick(t: HTMLElement): boolean {
  const a = t.closest<HTMLElement>("[data-ab]"); if (!a) return false;
  const what = a.dataset.ab, c = ctx.connection(), id = currentId();
  if (what === "refresh") { loadedFor = ""; void enterBackend(); }
  else if (what === "account") ctx.openAccount();
  else if (what === "wizard") openBackendWizard();
  else if (what === "link" && a.dataset.id) { const r = rows.find((x) => x.id === a.dataset.id); if (r) { void (async () => { try { const v = await backendGet(c, r.id); ctx.setBackend({ id: v.id, name: v.name, engine: "postgres", kind: v.kind, plan: v.plan, mode: v.mode, connection: v.config.connection, sync: v.config.sync }); loadedFor = ""; await enterBackend(); ctx.toast(`Projet relié au serveur « ${v.name} ».`, "success"); } catch (e) { ctx.toast(describeError(e), "error"); } })(); } }
  else if (what === "unlink") { ctx.setBackend(null); cur = null; loadedFor = ""; ctx.toast("Projet délié (le serveur et ses données sont conservés).", "info"); ctx.rerender(); }
  else if (what === "publish" && c && id) { const { models, relations } = modelsOf(proj()); void act("publish", () => backendPublishModels(c, id, models, relations), async (r) => { cur = r.backend; const n = r.report?.created.length ?? 0, m = r.report?.altered.length ?? 0; ctx.toast(`Modèles publiés${n || m ? ` : ${n} table(s) créée(s), ${m} modifiée(s)` : ""}.${r.report?.warnings.length ? ` ${r.report.warnings.length} avertissement(s).` : ""}`, "success"); }); }
  else if (what === "key-close") { newKey = null; ctx.rerender(); }
  else if (what === "key-revoke" && c && id && a.dataset.id) { const kid = a.dataset.id; void act("revoke", () => backendRevokeKey(c, id, kid), async () => { keys = await backendKeys(c, id); ctx.toast("Clé révoquée.", "success"); }); }
  else if (what === "user-del" && c && id && a.dataset.id) { const uid = a.dataset.id; void act("udel", () => backendDeleteUser(c, id, uid), async () => { users = await backendUsers(c, id); ctx.toast("Utilisateur supprimé.", "success"); }); }
  else if (what === "env" && newKey && id) { const blob = new Blob([clientEnvText(id, newKey.key, cur?.mode ?? "direct")], { type: "text/plain;charset=utf-8" }); const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = `${id}.autobackend.env`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 1000); }
  else if (what === "delete") { confirmDel = id; ctx.rerender(); }
  else if (what === "delete-no") { confirmDel = ""; ctx.rerender(); }
  else if (what === "delete-yes" && c && id) { void act("delete", () => backendDelete(c, id), async () => { ctx.setBackend(null); cur = null; loadedFor = ""; confirmDel = ""; rows = await backendList(c).catch(() => []); ctx.toast("Serveur supprimé avec ses données.", "success"); }); }
  else return false;
  return true;
}
