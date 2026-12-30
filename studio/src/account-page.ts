// Page « Connexion » et « Profil » du Studio (plein écran, responsive).
// Toute la communication avec le serveur passe par account.ts : l'adresse du backend
// est interne et n'apparaît jamais dans l'interface.
import {
  AccountError, PLAN_CATALOG, addPaymentMethod, cachedAccount, clearSession, fetchAccount, fetchMaishaPay, initials, listPaymentMethods, login, logout,
  operatorLabel, passwordStrength, planOf, register, removePaymentMethod, sessionToken, setDefaultPaymentMethod, startMobileMoneyPayment, validEmail,
  validMobileMoneyNumber, validPhone, waitForPayment,
  type AccountUser, type OnlinePaymentProvider, type PaymentMethod, type PaymentMethods, type PlanId,
} from "./account.ts";
import { daysUntil, esc, formatDate, icon } from "./ui-kit.ts";

export interface AccountPageHooks {
  toast(message: string, kind?: "info" | "error" | "success"): void;
  /** Appelé à chaque changement d'état du compte (connexion, déconnexion, actualisation). */
  onChange(user: AccountUser | null, online: boolean): void;
}

type AuthMode = "login" | "register";
type View = "guest" | "profile";

const HASH_LOGIN = "#/connexion";
const HASH_PROFILE = "#/profil";

let hooks: AccountPageHooks;
let root: HTMLElement | null = null;
let mode: AuthMode = "login";
let busy = false;
let user: AccountUser | null = null;
let online = false;
let banner = "";
// Paiement en ligne : fournisseur actif, numéros enregistrés et offre en cours d'achat.
let payProvider: OnlinePaymentProvider | null = null;
let payLoaded = false;
let methods: PaymentMethod[] = [];
let methodsMax = 5;
let selectedPlan: PlanId | null = null;
let selectedMethodId: number | null = null;

const STATUS_LABELS: Record<string, string> = { active: "Actif", grace: "Période de grâce", expired: "Expiré", cancelled: "Annulé", canceled: "Annulé" };

export function initAccountPage(h: AccountPageHooks) {
  hooks = h;
  if (root) return;
  root = document.createElement("section");
  root.id = "account-page";
  root.className = "ac-page";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Compte BERKIOS");
  root.innerHTML = `<div class="ac-glow" aria-hidden="true"></div>
    <header class="ac-top"><div class="ac-brand"><span class="ac-logo">B</span><span><b>BERKIOS GRAPHIC</b><small>Compte et abonnement</small></span></div>
      <button type="button" class="ac-back" data-ac="close" hidden>${icon("back", 16)}<span>Retour au Studio</span></button></header>
    <main class="ac-main" id="ac-main"></main>`;
  document.body.appendChild(root);
  root.addEventListener("click", onClick);
  root.addEventListener("submit", onSubmit);
  root.addEventListener("input", onInput);
  root.addEventListener("change", onChange);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isAccountPageOpen() && sessionToken()) hideAccountPage(); });
  window.addEventListener("hashchange", syncFromHash);
}

/** Ouvre la page selon l'URL (#/connexion, #/profil) lorsque l'application démarre. */
export function openFromHash(): boolean {
  if (location.hash !== HASH_LOGIN && location.hash !== HASH_PROFILE) return false;
  showAccountPage();
  return true;
}
function syncFromHash() {
  if (location.hash === HASH_LOGIN || location.hash === HASH_PROFILE) showAccountPage();
  else if (root && !root.hidden && sessionToken()) root.hidden = true;
}
function setHash(hash: string) {
  try { history.replaceState(null, "", hash || location.pathname + location.search); } catch { /* hash indisponible */ }
}

export function isAccountPageOpen(): boolean { return !!root && !root.hidden; }

export function showAccountPage(options: { mode?: AuthMode } = {}) {
  if (!root) return;
  if (options.mode) mode = options.mode;
  user = sessionToken() ? cachedAccount() : null;
  banner = "";
  root.hidden = false;
  document.body.classList.add("ac-open");
  render();
  setHash(sessionToken() ? HASH_PROFILE : HASH_LOGIN);
  if (sessionToken()) void refreshAccount();
  queueMicrotask(() => root?.querySelector<HTMLElement>("input:not([type=hidden])")?.focus({ preventScroll: true }));
}

export function hideAccountPage() {
  if (!root || !sessionToken()) return; // la connexion reste obligatoire
  root.hidden = true;
  document.body.classList.remove("ac-open");
  if (location.hash === HASH_LOGIN || location.hash === HASH_PROFILE) setHash("");
}

/** Vérifie le compte auprès du serveur ; retombe sur le dernier état connu si le réseau est coupé. */
export async function refreshAccount(): Promise<void> {
  if (!sessionToken()) { user = null; online = false; hooks.onChange(null, false); if (root && !root.hidden) render(); return; }
  try {
    user = await fetchAccount(); online = true; banner = "";
    hooks.onChange(user, true);
  } catch (error) {
    if (error instanceof AccountError && error.kind === "unauthorized") {
      clearSession(); resetPayState(); user = null; online = false; banner = "";
      hooks.onChange(null, false);
      if (root) { root.hidden = false; document.body.classList.add("ac-open"); setHash(HASH_LOGIN); render("Votre session a expiré. Reconnectez-vous pour continuer."); }
      return;
    }
    user = cachedAccount(); online = false;
    banner = user ? "Mode hors ligne : dernier état connu de votre abonnement. Il sera vérifié dès le retour d’Internet." : (error instanceof Error ? error.message : "");
    hooks.onChange(user, false);
  }
  if (root && !root.hidden) render();
}

// ───────────── Rendu ─────────────
function currentView(): View { return sessionToken() ? "profile" : "guest"; }

function render(notice = "") {
  const main = root?.querySelector<HTMLElement>("#ac-main");
  if (!root || !main) return;
  const view = currentView();
  root.querySelector<HTMLElement>(".ac-back")!.hidden = view !== "profile";
  root.dataset.view = view;
  main.innerHTML = view === "guest" ? guestView() : profileView();
  if (notice) setAlert(notice, "info");
  if (view === "profile") { renderPayParts(); void loadPayData(); }
}

function guestView(): string {
  return `<div class="ac-guest">
    <aside class="ac-aside">
      <span class="ac-kicker">COMPTE BERKIOS</span>
      <h1>Créez partout,<br><em>sans limite.</em></h1>
      <p class="ac-lead">Un seul compte pour BERKIOS Studio, Code et Core. Connectez-vous une fois : vous pouvez ensuite travailler hors ligne.</p>
      <ul class="ac-points">
        <li>${icon("shield", 20)}<span><b>Connexion sécurisée</b><small>Mot de passe chiffré, session liée à votre compte.</small></span></li>
        <li>${icon("cloudoff", 20)}<span><b>Travail hors ligne</b><small>Votre abonnement reste reconnu sans Internet.</small></span></li>
        <li>${icon("layers", 20)}<span><b>Free, Pro et Premium</b><small>Commencez gratuitement, évoluez quand vous voulez.</small></span></li>
      </ul>
    </aside>
    <section class="ac-card" aria-labelledby="ac-title">
      <div class="ac-tabs" role="tablist" aria-label="Type d’accès">
        <button type="button" role="tab" id="ac-tab-login" data-ac-tab="login" aria-selected="${mode === "login"}">Connexion</button>
        <button type="button" role="tab" id="ac-tab-register" data-ac-tab="register" aria-selected="${mode === "register"}">Créer un compte</button>
      </div>
      <h2 id="ac-title">${mode === "login" ? "Bon retour parmi nous" : "Créer votre compte gratuit"}</h2>
      <p class="ac-sub">${mode === "login" ? "Connectez-vous pour reprendre vos projets." : "Une minute suffit. L’offre Free est incluse, sans carte bancaire."}</p>
      <div class="ac-alert" id="ac-alert" role="alert" aria-live="polite" hidden></div>
      <form id="ac-form" novalidate autocomplete="on" data-mode="${mode}">${mode === "login" ? loginFields() : registerFields()}</form>
      <p class="ac-switch">${mode === "login" ? `Pas encore de compte ? <button type="button" class="ac-link" data-ac-tab="register">Créer un compte</button>` : `Déjà inscrit ? <button type="button" class="ac-link" data-ac-tab="login">Se connecter</button>`}</p>
    </section>
  </div>`;
}

function passwordField(autocomplete: string, hint = "") {
  return `<div class="ac-field" data-field="password"><label for="ac-password">Mot de passe</label>
    <div class="ac-input has-action">${icon("lock", 18)}<input id="ac-password" name="password" type="password" autocomplete="${autocomplete}" placeholder="${mode === "register" ? "10 caractères minimum" : "Votre mot de passe"}" required aria-describedby="ac-password-err" />
      <button type="button" class="ac-eye" data-ac="toggle-password" aria-label="Afficher le mot de passe" aria-pressed="false">${icon("eye", 18)}</button></div>
    ${hint}<small class="ac-err" id="ac-password-err"></small></div>`;
}
function loginFields() {
  return `<div class="ac-field" data-field="identifier"><label for="ac-identifier">E-mail ou téléphone</label>
      <div class="ac-input">${icon("user", 18)}<input id="ac-identifier" name="identifier" type="text" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="vous@exemple.com ou +243…" required aria-describedby="ac-identifier-err" /></div><small class="ac-err" id="ac-identifier-err"></small></div>
    ${passwordField("current-password")}
    <button type="submit" class="ac-submit" ${busy ? "disabled" : ""}><span class="ac-spin" aria-hidden="true"></span><span class="ac-submit-label">Se connecter</span></button>`;
}
function registerFields() {
  return `<div class="ac-field" data-field="email"><label for="ac-email">Adresse e-mail</label>
      <div class="ac-input">${icon("mail", 18)}<input id="ac-email" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="vous@exemple.com" required aria-describedby="ac-email-err" /></div><small class="ac-err" id="ac-email-err"></small></div>
    <div class="ac-field" data-field="phone"><label for="ac-phone">Téléphone avec indicatif pays</label>
      <div class="ac-input">${icon("phone", 18)}<input id="ac-phone" name="phone" type="tel" autocomplete="tel" placeholder="+243 …" required aria-describedby="ac-phone-err" /></div><small class="ac-err" id="ac-phone-err"></small></div>
    ${passwordField("new-password", `<div class="ac-meter" data-score="0" aria-hidden="true"><i></i><i></i><i></i><i></i><span id="ac-meter-label"></span></div>`)}
    <button type="submit" class="ac-submit" ${busy ? "disabled" : ""}><span class="ac-spin" aria-hidden="true"></span><span class="ac-submit-label">Créer mon compte Free</span></button>
    <p class="ac-fine">En créant un compte, vous obtenez l’offre Free. Vous pourrez passer à Pro ou Premium depuis votre profil, par Mobile Money.</p>`;
}

function profileView(): string {
  const u = user ?? cachedAccount();
  if (!u) return `<div class="ac-profile"><div class="ac-loading"><span class="ac-spin on" aria-hidden="true"></span><p>Chargement de votre profil…</p></div></div>`;
  const plan = planOf(u), info = PLAN_CATALOG[plan];
  const sub = u.subscription ?? {};
  const left = daysUntil(sub.expiresAt);
  const status = STATUS_LABELS[String(sub.status ?? "active")] ?? String(sub.status ?? "Actif");
  const expiry = sub.expiresAt ? formatDate(sub.expiresAt) : "";
  const tone = left !== null && left <= 7 ? "warn" : "ok";
  const member = formatDate(u.createdAt);
  return `<div class="ac-profile">
    <section class="ac-hero">
      <div class="ac-avatar" aria-hidden="true">${esc(initials(u))}</div>
      <div class="ac-id"><h1>${esc(u.email)}</h1>
        <p>${u.phone && !u.phone.startsWith("legacy-") ? `${icon("phone", 15)} ${esc(u.phone)}` : `${icon("alert", 15)} Téléphone non renseigné`}${member ? ` <span class="ac-dot">·</span> Membre depuis le ${esc(member)}` : ""}</p>
        <div class="ac-badges"><span class="ac-badge plan-${plan}">${esc(info.label.toUpperCase())}</span><span class="ac-badge soft ${online ? "ok" : "off"}">${online ? "Vérifié en ligne" : "Hors ligne"}</span>${u.role === "admin" || u.role === "super_admin" ? `<span class="ac-badge soft">Administrateur</span>` : ""}</div></div>
      <div class="ac-hero-actions"><button type="button" class="ac-btn primary" data-ac="close">Continuer vers le Studio ${icon("arrow", 16)}</button>
        <button type="button" class="ac-btn" data-ac="refresh">${icon("refresh", 16)} Actualiser</button>
        <button type="button" class="ac-btn danger" data-ac="logout">${icon("logout", 16)} Déconnexion</button></div>
    </section>
    ${banner ? `<div class="ac-banner" role="status">${icon("cloudoff", 18)}<span>${esc(banner)}</span></div>` : ""}
    <div class="ac-alert" id="ac-alert" role="alert" aria-live="polite" hidden></div>
    <div class="ac-grid">
      <section class="ac-panel"><h2>Abonnement</h2>
        <div class="ac-plan-line"><b>Édition ${esc(info.label)}</b><span class="ac-status ${tone}">${esc(status)}</span></div>
        <ul class="ac-list">${info.features.map((f) => `<li>${icon("check", 16)}<span>${esc(f)}</span></li>`).join("")}</ul>
        ${expiry ? `<p class="ac-meta">${left !== null && left < 0 ? "Expiré le" : "Expire le"} <b>${esc(expiry)}</b>${left !== null && left >= 0 ? ` · ${left} jour${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}` : ""}</p>` : plan === "free" ? `<p class="ac-meta">Offre gratuite, sans date d’expiration.</p>` : ""}
        ${sub.graceUntil && status === "Période de grâce" ? `<p class="ac-meta warn">Période de grâce jusqu’au <b>${esc(formatDate(sub.graceUntil))}</b>. Renouvelez votre offre pour éviter toute interruption.</p>` : ""}
        ${u.machineBound ? `<p class="ac-meta">${icon("key", 15)} Offre liée à cet appareil.</p>` : ""}
      </section>
      <section class="ac-panel" id="ac-methods-panel"></section>
    </div>
    <section class="ac-panel" id="ac-pay-panel" hidden></section>
    <section class="ac-panel"><h2>Les offres</h2>
      <div class="ac-plans" id="ac-plans"></div>
      <p class="ac-fine" id="ac-plans-note"></p>
    </section>
  </div>`;
}

function planCard(id: PlanId, current: PlanId): string {
  const p = PLAN_CATALOG[id];
  const payable = id !== "free" && !!payProvider?.prices?.[id];
  const cta = payable ? `<button type="button" class="ac-btn ac-plan-cta${id === current ? "" : " primary"}" data-ac="choose-plan" data-plan="${id}">${id === current ? "Renouveler" : "Choisir et payer"}</button>` : "";
  return `<article class="ac-plan-card${id === current ? " current" : ""}${id === "premium" ? " featured" : ""}${id === selectedPlan ? " selected" : ""}"><header><b>${esc(p.label)}</b>${id === current ? `<span class="ac-badge">Offre actuelle</span>` : ""}</header>
    <p class="ac-price"><strong>${esc(p.price)}</strong><span>${esc(p.period)}</span></p>
    <ul>${p.features.map((f) => `<li>${icon("check", 15)}<span>${esc(f)}</span></li>`).join("")}</ul>${cta}</article>`;
}

// ───────────── Interactions ─────────────
function setAlert(message: string, tone: "error" | "info" | "success" = "error", id = "ac-alert") {
  const el = root?.querySelector<HTMLElement>(`#${id}`);
  if (!el) return;
  el.hidden = !message;
  el.dataset.tone = tone;
  el.innerHTML = message ? `${icon(tone === "error" ? "alert" : tone === "success" ? "check" : "spark", 18)}<span>${esc(message)}</span>` : "";
}
function setFieldError(field: string, message: string) {
  const wrap = root?.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (!wrap) return;
  wrap.classList.toggle("invalid", Boolean(message));
  const err = wrap.querySelector<HTMLElement>(".ac-err");
  if (err) err.textContent = message;
  wrap.querySelector<HTMLInputElement>("input")?.setAttribute("aria-invalid", message ? "true" : "false");
}
function setBusy(form: HTMLFormElement, value: boolean, label?: string) {
  busy = value;
  form.classList.toggle("busy", value);
  const submit = form.querySelector<HTMLButtonElement>(".ac-submit");
  if (submit) { submit.disabled = value; if (label) submit.querySelector<HTMLElement>(".ac-submit-label")!.textContent = label; }
}

function onInput(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.id === "ac-password" && mode === "register") {
    const s = passwordStrength(input.value);
    const meter = root?.querySelector<HTMLElement>(".ac-meter");
    if (meter) { meter.dataset.score = String(s.score); meter.querySelector<HTMLElement>("#ac-meter-label")!.textContent = s.label; }
  }
  const wrap = input.closest<HTMLElement>("[data-field]");
  if (wrap?.classList.contains("invalid")) setFieldError(wrap.dataset.field!, "");
}

function onClick(event: MouseEvent) {
  const target = event.target as HTMLElement;
  const tab = target.closest<HTMLElement>("[data-ac-tab]");
  if (tab && !busy) { mode = tab.dataset.acTab === "register" ? "register" : "login"; render(); root?.querySelector<HTMLElement>("input")?.focus(); return; }
  const action = target.closest<HTMLElement>("[data-ac]")?.dataset.ac;
  switch (action) {
    case "close": hideAccountPage(); break;
    case "refresh": { banner = ""; setAlert(""); void refreshAccount().then(() => { if (online) hooks.toast("Abonnement actualisé.", "success"); }); break; }
    case "logout": void doLogout(); break;
    case "choose-plan": chooseSelectedPlan(target.closest<HTMLElement>("[data-plan]")?.dataset.plan); break;
    case "cancel-pay": if (!busy) { selectedPlan = null; renderPayParts(); } break;
    case "focus-method": { const el = root?.querySelector<HTMLInputElement>("#ac-method-phone"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); break; }
    case "method-delete": void doRemoveMethod(Number(target.closest<HTMLElement>("[data-id]")?.dataset.id)); break;
    case "method-default": void doDefaultMethod(Number(target.closest<HTMLElement>("[data-id]")?.dataset.id)); break;
    case "toggle-password": {
      const btn = target.closest<HTMLButtonElement>("button")!, input = root!.querySelector<HTMLInputElement>("#ac-password")!;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-pressed", String(show)); btn.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
      btn.innerHTML = icon(show ? "eyeoff" : "eye", 18);
      break;
    }
  }
}

function onSubmit(event: Event) {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (busy) return;
  if (form.id === "ac-form") void doAuth(form);
  else if (form.id === "ac-method-form") void doAddMethod(form);
  else if (form.id === "ac-pay-form") void doPay(form);
}

function value(form: HTMLFormElement, name: string): string { return (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? ""; }

async function doAuth(form: HTMLFormElement) {
  setAlert("");
  const password = value(form, "password");
  let ok = true;
  const fail = (field: string, message: string) => { setFieldError(field, message); ok = false; };
  if (mode === "login") {
    const identifier = value(form, "identifier").trim();
    setFieldError("identifier", ""); setFieldError("password", "");
    if (!identifier) fail("identifier", "Saisissez votre e-mail ou votre téléphone.");
    if (!password) fail("password", "Saisissez votre mot de passe.");
  } else {
    setFieldError("email", ""); setFieldError("phone", ""); setFieldError("password", "");
    if (!validEmail(value(form, "email"))) fail("email", "Saisissez une adresse e-mail valide.");
    if (!validPhone(value(form, "phone"))) fail("phone", "Saisissez un numéro valide avec l’indicatif pays, par exemple +243…");
    if (!passwordStrength(password).acceptable) fail("password", "Le mot de passe doit contenir au moins 10 caractères.");
  }
  if (!ok) { form.querySelector<HTMLElement>(".invalid input")?.focus(); return; }
  setBusy(form, true, mode === "login" ? "Connexion…" : "Création du compte…");
  try {
    user = mode === "login" ? await login(value(form, "identifier"), password) : await register({ email: value(form, "email"), phone: value(form, "phone"), password });
    online = true; banner = "";
    hooks.onChange(user, true);
    hooks.toast(mode === "login" ? `Bienvenue ${user.email}` : "Compte créé. Bienvenue sur BERKIOS !", "success");
    busy = false;
    setHash(HASH_PROFILE);
    render();
  } catch (error) {
    busy = false;
    setBusy(form, false, mode === "login" ? "Se connecter" : "Créer mon compte Free");
    const message = error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
    setAlert(message);
  }
}

async function doLogout() {
  if (busy) return;
  busy = true;
  await logout();
  busy = false; user = null; online = false; banner = ""; mode = "login"; resetPayState();
  hooks.onChange(null, false);
  hooks.toast("Vous êtes déconnecté.", "info");
  setHash(HASH_LOGIN);
  render();
}


// ───────────── Paiement Mobile Money (MaishaPay) : numéros enregistrés + offre choisie ─────────────
function resetPayState() { payProvider = null; payLoaded = false; methods = []; methodsMax = 5; selectedPlan = null; selectedMethodId = null; }

function handleUnauthorized() {
  clearSession(); resetPayState(); user = null; online = false;
  hooks.onChange(null, false);
  render("Votre session a expiré. Reconnectez-vous.");
}

/** Charge le fournisseur actif puis les numéros du compte ; met à jour uniquement les zones concernées. */
async function loadPayData() {
  const provider = await fetchMaishaPay();
  let list: PaymentMethods | null = null;
  if (provider) {
    try { list = await listPaymentMethods(); }
    catch (error) { if (error instanceof AccountError && error.kind === "unauthorized") { handleUnauthorized(); return; } /* réseau : on garde la liste connue */ }
  }
  if (!sessionToken()) return;
  payProvider = provider; payLoaded = true;
  if (list) { methods = list.methods; methodsMax = list.max; }
  if (root && !root.hidden && currentView() === "profile") renderPayParts();
}

/** Conserve ce que la personne est en train de saisir quand une zone est redessinée. */
function keepInputs(container: HTMLElement, update: () => void) {
  const saved = new Map<string, string>();
  container.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[name], select[name]").forEach((el) => { if ((el as HTMLInputElement).type !== "radio") saved.set(el.name, el.value); });
  const active = document.activeElement as HTMLElement | null;
  const focusId = active && container.contains(active) ? active.id : "";
  update();
  container.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[name], select[name]").forEach((el) => { if ((el as HTMLInputElement).type !== "radio" && saved.has(el.name)) el.value = saved.get(el.name)!; });
  if (focusId) container.querySelector<HTMLElement>(`#${focusId}`)?.focus({ preventScroll: true });
}

function renderPayParts(options: { resetMethodForm?: boolean } = {}) {
  if (!root) return;
  const methodsEl = root.querySelector<HTMLElement>("#ac-methods-panel"), payEl = root.querySelector<HTMLElement>("#ac-pay-panel");
  const plansEl = root.querySelector<HTMLElement>("#ac-plans"), noteEl = root.querySelector<HTMLElement>("#ac-plans-note");
  if (!methodsEl || !payEl || !plansEl || !noteEl) return;
  const current = planOf(user ?? cachedAccount());
  if (options.resetMethodForm) methodsEl.innerHTML = methodsPanel(); else keepInputs(methodsEl, () => { methodsEl.innerHTML = methodsPanel(); });
  plansEl.innerHTML = (Object.keys(PLAN_CATALOG) as PlanId[]).map((id) => planCard(id, current)).join("");
  noteEl.textContent = !payLoaded ? "" : payProvider ? "Choisissez une offre, puis payez avec l’un de vos numéros Mobile Money enregistrés." : "Le paiement en ligne n’est pas disponible pour le moment. Réessayez plus tard.";
  const html = payPanel();
  payEl.hidden = !html;
  if (html) payEl.innerHTML = html;
}

function operatorChip(operator: string) { return `<span class="ac-op op-${esc(operator.toLowerCase())}">${esc(operatorLabel(operator))}</span>`; }

function methodsPanel(): string {
  if (!payLoaded) return `<h2>Mes numéros Mobile Money</h2><div class="ac-loading mini"><span class="ac-spin on" aria-hidden="true"></span></div>`;
  if (!payProvider) return `<h2>Paiement en ligne</h2><p class="ac-muted">Le paiement par Mobile Money n’est pas disponible pour le moment. Réessayez plus tard.</p>`;
  const ops = payProvider.operators ?? [];
  const list = methods.length
    ? `<ul class="ac-methods">${methods.map((m) => `<li class="ac-method${m.isDefault ? " default" : ""}">${operatorChip(m.operator)}
        <span class="ac-method-body"><b>${esc(m.label || "Mon numéro")}</b><small>${esc(m.phoneMasked)}</small></span>
        ${m.isDefault ? `<span class="ac-badge soft ok">Par défaut</span>` : `<button type="button" class="ac-link" data-ac="method-default" data-id="${m.id}">Par défaut</button>`}
        <button type="button" class="ac-icon-btn" data-ac="method-delete" data-id="${m.id}" aria-label="Supprimer ce numéro">${icon("trash", 16)}</button></li>`).join("")}</ul>`
    : `<p class="ac-muted">Aucun numéro enregistré. Ajoutez votre numéro Mobile Money une seule fois : vous n’aurez plus à le saisir pour payer.</p>`;
  const form = methods.length >= methodsMax
    ? `<p class="ac-fine">Maximum ${methodsMax} numéros. Supprimez-en un pour en ajouter un autre.</p>`
    : `<form id="ac-method-form" class="ac-method-form" novalidate>
        <div class="ac-row2">
          <div class="ac-field"><label for="ac-method-op">Opérateur</label><div class="ac-input"><select id="ac-method-op" name="operator">${ops.map((o) => `<option value="${esc(o)}">${esc(operatorLabel(o))}</option>`).join("")}</select></div></div>
          <div class="ac-field"><label for="ac-method-label">Nom (facultatif)</label><div class="ac-input"><input id="ac-method-label" name="label" maxlength="30" autocomplete="off" placeholder="Mon M-Pesa" /></div></div>
        </div>
        <div class="ac-field" data-field="methodphone"><label for="ac-method-phone">Numéro Mobile Money</label>
          <div class="ac-input">${icon("phone", 18)}<input id="ac-method-phone" name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="0812345678 ou +243812345678" /></div><small class="ac-err"></small></div>
        <button type="submit" class="ac-submit"><span class="ac-spin" aria-hidden="true"></span><span class="ac-submit-label">Enregistrer ce numéro</span></button>
      </form>`;
  return `<h2>Mes numéros Mobile Money</h2>
    <div class="ac-alert" id="ac-method-alert" role="alert" aria-live="polite" hidden></div>
    ${list}${form}`;
}

function currentMethodId(): number | null {
  if (selectedMethodId !== null && methods.some((m) => m.id === selectedMethodId)) return selectedMethodId;
  return (methods.find((m) => m.isDefault) ?? methods[0])?.id ?? null;
}

function payPanel(): string {
  if (!selectedPlan || !payProvider) return "";
  const info = PLAN_CATALOG[selectedPlan], price = payProvider.prices?.[selectedPlan];
  if (!price) return "";
  const chosen = currentMethodId();
  const body = methods.length
    ? `<fieldset class="ac-choices"><legend>Payer avec</legend>${methods.map((m) => `<label class="ac-choice"><input type="radio" name="method" value="${m.id}" ${m.id === chosen ? "checked" : ""} />
        ${operatorChip(m.operator)}<span class="ac-method-body"><b>${esc(m.label || "Mon numéro")}</b><small>${esc(m.phoneMasked)}</small></span></label>`).join("")}</fieldset>
      <div class="ac-pay-actions"><button type="submit" class="ac-submit"><span class="ac-spin" aria-hidden="true"></span><span class="ac-submit-label">Payer ${price} $</span></button>
        <button type="button" class="ac-btn" data-ac="cancel-pay">Annuler</button></div>`
    : `<p class="ac-muted">Enregistrez d’abord un numéro Mobile Money pour payer. Vous ne le saisirez qu’une seule fois.</p>
      <div class="ac-pay-actions"><button type="button" class="ac-btn primary" data-ac="focus-method">${icon("plus", 16)} Ajouter un numéro</button><button type="button" class="ac-btn" data-ac="cancel-pay">Annuler</button></div>`;
  return `<h2>Payer l’offre ${esc(info.label)}</h2>
    <p class="ac-pay-sum"><strong>${price} $</strong><span>/ an · 12 mois d’accès</span></p>
    ${payProvider.mode === "sandbox" ? `<p class="ac-meta warn">Mode test : aucun argent réel n’est débité.</p>` : ""}
    <div class="ac-alert" id="ac-pay-alert" role="alert" aria-live="polite" hidden></div>
    <form id="ac-pay-form" novalidate>${body}</form>
    <p class="ac-fine">Vous recevrez une demande de confirmation sur votre téléphone. L’offre s’active automatiquement après validation.</p>`;
}

function chooseSelectedPlan(planId: string | undefined) {
  if (busy || !payProvider || (planId !== "starter" && planId !== "pro" && planId !== "premium")) return;
  selectedPlan = planId;
  renderPayParts();
  root?.querySelector<HTMLElement>("#ac-pay-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function onChange(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input?.name === "method" && input.type === "radio") selectedMethodId = Number(input.value);
}

async function doAddMethod(form: HTMLFormElement) {
  setAlert("", "error", "ac-method-alert"); setFieldError("methodphone", "");
  const phone = value(form, "phone");
  if (!validMobileMoneyNumber(phone)) { setFieldError("methodphone", "Numéro invalide. Exemple : 0812345678 ou +243812345678."); return; }
  setBusy(form, true, "Enregistrement…");
  try {
    const before = new Set(methods.map((m) => m.id));
    const result = await addPaymentMethod({ operator: value(form, "operator"), phone, label: value(form, "label") });
    methods = result.methods; methodsMax = result.max; busy = false;
    selectedMethodId = result.methods.find((m) => !before.has(m.id))?.id ?? selectedMethodId;
    renderPayParts({ resetMethodForm: true });
    setAlert("Numéro enregistré.", "success", "ac-method-alert");
  } catch (error) {
    busy = false; setBusy(form, false, "Enregistrer ce numéro");
    if (error instanceof AccountError && error.kind === "unauthorized") { handleUnauthorized(); return; }
    setAlert(error instanceof Error ? error.message : "Enregistrement impossible.", "error", "ac-method-alert");
  }
}

async function doRemoveMethod(id: number) {
  if (busy || !Number.isFinite(id)) return;
  busy = true;
  try {
    const result = await removePaymentMethod(id);
    methods = result.methods; methodsMax = result.max; busy = false;
    if (selectedMethodId === id) selectedMethodId = null;
    renderPayParts();
    setAlert("Numéro supprimé.", "info", "ac-method-alert");
  } catch (error) {
    busy = false;
    if (error instanceof AccountError && error.kind === "unauthorized") { handleUnauthorized(); return; }
    setAlert(error instanceof Error ? error.message : "Suppression impossible.", "error", "ac-method-alert");
  }
}

async function doDefaultMethod(id: number) {
  if (busy || !Number.isFinite(id)) return;
  busy = true;
  try {
    const result = await setDefaultPaymentMethod(id);
    methods = result.methods; methodsMax = result.max; busy = false;
    renderPayParts();
  } catch (error) {
    busy = false;
    if (error instanceof AccountError && error.kind === "unauthorized") { handleUnauthorized(); return; }
    setAlert(error instanceof Error ? error.message : "Action impossible.", "error", "ac-method-alert");
  }
}

async function doPay(form: HTMLFormElement) {
  setAlert("", "error", "ac-pay-alert");
  const plan = selectedPlan, methodId = Number(form.querySelector<HTMLInputElement>('input[name="method"]:checked')?.value);
  if (!plan || !Number.isFinite(methodId)) { setAlert("Choisissez le numéro avec lequel payer.", "error", "ac-pay-alert"); return; }
  const price = payProvider?.prices?.[plan] ?? "";
  setBusy(form, true, "Envoi de la demande…");
  try {
    const started = await startMobileMoneyPayment({ plan, methodId });
    setAlert(started.message || "Validez le paiement sur votre téléphone.", "info", "ac-pay-alert");
    setBusy(form, true, "En attente de votre validation…");
    const result = await waitForPayment(started.reference);
    busy = false;
    if (result.status === "paid") {
      if (result.user) { user = result.user; online = true; hooks.onChange(user, true); }
      selectedPlan = null;
      hooks.toast("Paiement confirmé : votre offre est activée.", "success");
      render(); setAlert("Paiement confirmé : votre offre est activée.", "success");
    } else if (result.status === "pending") {
      setBusy(form, false, `Payer ${price} $`);
      setAlert("Paiement toujours en attente. Si vous avez validé sur votre téléphone, actualisez dans un instant : l’offre s’activera automatiquement.", "info", "ac-pay-alert");
    } else {
      setBusy(form, false, `Payer ${price} $`);
      setAlert(result.status === "cancelled" ? "Paiement annulé sur le téléphone. Aucun montant n’a été débité." : "Le paiement a échoué. Aucun montant n’a été débité par Berkios ; réessayez.", "error", "ac-pay-alert");
    }
  } catch (error) {
    busy = false; setBusy(form, false, `Payer ${price} $`);
    if (error instanceof AccountError && error.kind === "unauthorized") { handleUnauthorized(); return; }
    setAlert(error instanceof Error ? error.message : "Paiement impossible.", "error", "ac-pay-alert");
  }
}
