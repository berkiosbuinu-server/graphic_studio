// BERKIOS GRAPHIC Studio — suivi du temps de l'offre Free et écran de limite atteinte.
import "./free-limit.css";
import { cachedAccount, planOf, sessionToken } from "./account.ts";
import {
  FREE_DAILY_LIMIT_MS, IDLE_AFTER_MS, formatRetryTime, isLimitReached, parseUsage, recordTick, unlockAt, usageKey,
  type FreeUsage,
} from "./free-usage.ts";

const TICK_MS = 15_000;
let started = false;
let lastInput = Date.now();
let openUpgrade: () => void = () => {};
let screen: HTMLElement | null = null;
let countdown: number | null = null;

function storageKey(): string { return usageKey(cachedAccount()?.email ?? ""); }
function load(): FreeUsage { try { return parseUsage(localStorage.getItem(storageKey())); } catch { return parseUsage(null); } }
function save(state: FreeUsage) { try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch { /* stockage indisponible */ } }
const isFreeSession = () => Boolean(sessionToken()) && planOf(cachedAccount()) === "free";

function esc(v: string) { return v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c] as string)); }

function showScreen(state: FreeUsage, now: number) {
  const when = formatRetryTime(unlockAt(state), now);
  if (!screen) {
    screen = document.createElement("div");
    screen.id = "free-limit-screen";
    screen.setAttribute("role", "alertdialog");
    screen.setAttribute("aria-modal", "true");
    screen.setAttribute("aria-labelledby", "fl-title");
    document.body.appendChild(screen);
  }
  screen.innerHTML = `<div class="fl-card">
    <div class="fl-ico" aria-hidden="true">⏳</div>
    <h2 id="fl-title">Limite de l’offre Free atteinte</h2>
    <p class="fl-msg">Vous avez atteint votre limite d’offre Free : 2 heures de travail par jour.</p>
    <p class="fl-retry">Mettez à niveau ou réessayez <b>${esc(when)}</b>.</p>
    <p class="fl-left" id="fl-left"></p>
    <div class="fl-actions"><button type="button" class="fl-upgrade" id="fl-upgrade">Mettre à niveau</button></div>
  </div>`;
  screen.querySelector<HTMLButtonElement>("#fl-upgrade")?.addEventListener("click", () => openUpgrade());
  screen.hidden = false;
  document.body.classList.add("free-limit-open");
  screen.querySelector<HTMLButtonElement>("#fl-upgrade")?.focus();
  updateCountdown(state);
  if (countdown === null) countdown = window.setInterval(() => updateCountdown(load()), 1000);
}
function updateCountdown(state: FreeUsage) {
  const el = screen?.querySelector<HTMLElement>("#fl-left"); if (!el) return;
  const ms = Math.max(0, unlockAt(state) - Date.now());
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  el.textContent = `Disponible dans ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function hideScreen() {
  if (countdown !== null) { clearInterval(countdown); countdown = null; }
  if (screen) screen.hidden = true;
  document.body.classList.remove("free-limit-open");
}

/** Un relevé : compte le temps actif, bloque ou débloque l'écran selon l'état. */
export function freeUsageTick(now = Date.now()) {
  if (!isFreeSession()) { hideScreen(); return; } // Starter/Pro/Premium ou déconnecté : aucun quota
  const active = document.visibilityState === "visible" && now - lastInput < IDLE_AFTER_MS;
  const blocked = isLimitReached(load(), now);
  const next = blocked ? load() : recordTick(load(), now, active);
  if (!blocked) save(next);
  if (isLimitReached(next, now)) showScreen(next, now); else hideScreen();
}

export function startFreeUsageGuard(hooks: { openUpgrade: () => void }) {
  openUpgrade = hooks.openUpgrade;
  if (started) return;
  started = true;
  const mark = () => { lastInput = Date.now(); };
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(type, mark, { passive: true, capture: true });
  window.addEventListener("pointermove", (() => { let t = 0; return () => { const n = Date.now(); if (n - t > 2000) { t = n; mark(); } }; })(), { passive: true, capture: true });
  // Bloque aussi les saisies clavier derrière l'écran de limite.
  window.addEventListener("keydown", (e) => {
    if (!document.body.classList.contains("free-limit-open")) return;
    if (e.target instanceof Node && screen?.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  document.addEventListener("visibilitychange", () => freeUsageTick());
  window.setInterval(() => freeUsageTick(), TICK_MS);
  freeUsageTick(); // dès le démarrage : un compte déjà bloqué le reste après rechargement
}

export const FREE_LIMIT_LABEL = `${FREE_DAILY_LIMIT_MS / 3_600_000} h`;
