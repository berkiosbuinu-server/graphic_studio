// BERKIOS GRAPHIC Studio — quota de temps de travail de l'offre Free.
//
// Règle : un compte Free peut travailler 2 h cumulées par fenêtre de 24 h. La fenêtre démarre à la
// première activité ; une fois les 2 h consommées, le Studio est bloqué jusqu'à la fin de la fenêtre
// (« réessayez demain à {heure} »). Seul le temps d'activité réelle est compté (onglet visible et
// saisie récente). Module sans DOM : testable avec `node --test`.
//
// ⚠ Ce compteur vit dans le stockage local : il guide l'utilisateur mais n'est pas inviolable.
// Pour une garantie forte, le serveur de compte doit tenir le même décompte.

export const FREE_DAILY_LIMIT_MS = 2 * 60 * 60 * 1000;
export const FREE_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Plus grand intervalle compté entre deux relevés (au-delà : veille de l'ordinateur, onglet figé…). */
export const MAX_STEP_MS = 30_000;
/** Sans saisie depuis ce délai, l'utilisateur est considéré inactif (le temps n'est plus compté). */
export const IDLE_AFTER_MS = 5 * 60 * 1000;

export interface FreeUsage {
  /** Début de la fenêtre de 24 h en cours (ms epoch) ; 0 = aucune activité encore. */
  windowStart: number;
  /** Temps d'activité consommé dans la fenêtre (ms). */
  usedMs: number;
  /** Dernier relevé (ms epoch), partagé entre onglets pour éviter de compter deux fois. */
  lastTick: number;
}

export const EMPTY_USAGE: FreeUsage = { windowStart: 0, usedMs: 0, lastTick: 0 };

export function parseUsage(raw: string | null | undefined): FreeUsage {
  try {
    const v = JSON.parse(raw || "null") as Partial<FreeUsage> | null;
    if (!v || typeof v !== "object") return { ...EMPTY_USAGE };
    const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
    return { windowStart: num(v.windowStart), usedMs: Math.min(num(v.usedMs), FREE_DAILY_LIMIT_MS), lastTick: num(v.lastTick) };
  } catch { return { ...EMPTY_USAGE }; }
}

/** Remet à zéro si la fenêtre de 24 h est terminée. */
export function rollWindow(state: FreeUsage, now: number): FreeUsage {
  if (state.windowStart > 0 && (now >= state.windowStart + FREE_WINDOW_MS || now < state.windowStart)) {
    return { windowStart: 0, usedMs: 0, lastTick: now };
  }
  return state;
}

/**
 * Enregistre un relevé. `active` = l'utilisateur travaille réellement (onglet visible, saisie récente).
 * Le temps ajouté est borné par MAX_STEP_MS et par le temps écoulé depuis le dernier relevé.
 */
export function recordTick(state: FreeUsage, now: number, active: boolean): FreeUsage {
  const s = rollWindow(state, now);
  const elapsed = s.lastTick > 0 ? Math.max(0, now - s.lastTick) : 0;
  const add = active ? Math.min(elapsed > 0 ? elapsed : MAX_STEP_MS / 2, MAX_STEP_MS) : 0;
  if (add <= 0) return { ...s, lastTick: now };
  const windowStart = s.windowStart > 0 ? s.windowStart : now;
  return { windowStart, usedMs: Math.min(s.usedMs + add, FREE_DAILY_LIMIT_MS), lastTick: now };
}

export function isLimitReached(state: FreeUsage, now: number): boolean {
  const s = rollWindow(state, now);
  return s.usedMs >= FREE_DAILY_LIMIT_MS;
}

export function remainingMs(state: FreeUsage, now: number): number {
  const s = rollWindow(state, now);
  return Math.max(0, FREE_DAILY_LIMIT_MS - s.usedMs);
}

/** Instant où le quota est de nouveau disponible (fin de la fenêtre de 24 h). */
export function unlockAt(state: FreeUsage): number {
  return state.windowStart > 0 ? state.windowStart + FREE_WINDOW_MS : 0;
}

/** « demain à 08:30 » (ou « aujourd'hui à 23:10 » si la fenêtre se termine le jour même). */
export function formatRetryTime(unlock: number, now: number, locale = "fr-FR"): string {
  const d = new Date(unlock), n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return `${sameDay ? "aujourd’hui" : "demain"} à ${time}`;
}

export function limitMessage(unlock: number, now: number): string {
  return `Vous avez atteint votre limite d’offre Free ; mettre à niveau ou réessayez ${formatRetryTime(unlock, now)}.`;
}

export function usageKey(email: string): string {
  return `berkios.graphic.free-usage.v1:${(email || "anonyme").trim().toLowerCase()}`;
}
