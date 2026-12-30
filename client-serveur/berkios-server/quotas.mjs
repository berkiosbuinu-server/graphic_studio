// Offres et quotas d'hébergement. Les quotas s'appliquent par ENTREPRISE (tenant) ; sans quota enregistré : illimité (comportement historique).
export const PLAN_LIMITS = {
  solo: { workbooks: 1, rows: 10_000, calls: 30_000, keys: 2, queries: 10 },
  equipe: { workbooks: 3, rows: 200_000, calls: 500_000, keys: 5, queries: 30 },
  entreprise: { workbooks: 10, rows: 1_000_000, calls: 3_000_000, keys: 20, queries: 60 },
  editeur: { workbooks: 10, rows: 1_000_000, calls: 3_000_000, keys: 50, queries: 60 }, // ancienne offre : clients illimités sauf réglage du support
  // Offre Éditeur par paliers de clients : le prix suit le nombre de clients de l'éditeur.
  editeur10: { workbooks: 10, rows: 300_000, calls: 1_000_000, keys: 50, queries: 60 },
  editeur50: { workbooks: 10, rows: 1_000_000, calls: 3_000_000, keys: 50, queries: 60 },
  editeur100: { workbooks: 10, rows: 2_000_000, calls: 6_000_000, keys: 50, queries: 60 },
  editeur500: { workbooks: 10, rows: 5_000_000, calls: 15_000_000, keys: 50, queries: 60 },
};
/** Nombre de clients finaux inclus dans chaque palier (null = illimité). Au-delà de 500 : offre « custom » sur devis. */
export const PLAN_CLIENTS = { editeur10: 10, editeur50: 50, editeur100: 100, editeur500: 500 };
/** Limite de clients effective : réglage du support sinon palier de l'offre ; null = illimité. */
export const clientsLimitOf = (q) => (q && Object.hasOwn(q.overrides ?? {}, "clients") ? q.overrides.clients : (PLAN_CLIENTS[q?.plan] ?? null));
export const LIMIT_KEYS = ["workbooks", "rows", "calls", "keys", "queries"];
export const WARN_AT = 0.8;
export const monthOf = (d = new Date()) => d.toISOString().slice(0, 7);

/** Valide { plan, overrides } et renvoie la forme enregistrée. plan : solo | equipe | entreprise | editeur | custom. */
export function normalizeQuota(raw, fail) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw fail("Corps invalide : { plan, overrides? } attendu.");
  const plan = String(raw.plan ?? "");
  if (plan !== "custom" && !Object.hasOwn(PLAN_LIMITS, plan)) throw fail(`plan : ${[...Object.keys(PLAN_LIMITS), "custom"].join(", ")}.`);
  const ov = {};
  for (const [k, v] of Object.entries(raw.overrides ?? {})) {
    if (!LIMIT_KEYS.includes(k) && k !== "clients") throw fail(`Limite inconnue : « ${k} » (${[...LIMIT_KEYS, "clients"].join(", ")}).`);
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1e12)) throw fail(`Limite « ${k} » : entier positif, ou null pour illimité.`);
    ov[k] = v;
  }
  if (plan === "custom") for (const k of LIMIT_KEYS) if (!(k in ov)) ov[k] = null;
  let expiresAt;
  if (raw.expiresAt !== undefined) {
    if (raw.expiresAt === null) expiresAt = null;
    else { const t = Date.parse(String(raw.expiresAt)); if (!Number.isFinite(t)) throw fail("expiresAt : date invalide (ex. 2027-03-31) ou null (sans échéance)."); expiresAt = t; }
  }
  return { plan, overrides: ov, expiresAt };
}

// ───────────── Abonnements : essai, périodes, promotion, prix ─────────────
export const TRIAL_DAYS = 14;
export const PRICE_USD = { solo: 3, equipe: 15, entreprise: 39, editeur: 79, editeur10: 30, editeur50: 89, editeur100: 149, editeur500: 299 }; // par mois
/** Durée de service obtenue : 1 mois ; 3 mois payés = 4 mois (1 mois offert) ; annuel = 12 mois avec 30 % de réduction. */
export const BILLING = { monthly: { months: 1, label: "mensuel" }, quarterly: { months: 4, label: "3 mois + 1 offert" }, yearly: { months: 12, label: "annuel (-30 %)" } };
/** Montant à payer, en cents. */
export function amountCents(plan, billing) {
  const m = PRICE_USD[plan]; if (!m || !BILLING[billing]) return null;
  return Math.round((billing === "monthly" ? m : billing === "quarterly" ? m * 3 : m * 12 * 0.7)) * 100;
}
export function addMonths(ts, n) { const d = new Date(ts); const day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + n); if (d.getUTCDate() < day) d.setUTCDate(0); return d.getTime(); }
/** État d'accès d'une entreprise : none (pas d'offre) | trial | active | expired. */
export function accessOf(q, now = Date.now()) {
  if (!q) return { state: "none", expiresAt: null, daysLeft: null, trial: false };
  const exp = q.expiresAt ?? null, trial = Boolean(q.trial);
  if (exp === null) return { state: trial ? "trial" : "active", expiresAt: null, daysLeft: null, trial };
  const left = Math.ceil((exp - now) / 86_400_000);
  return { state: exp <= now ? "expired" : trial ? "trial" : "active", expiresAt: new Date(exp).toISOString(), daysLeft: Math.max(0, left), trial };
}
/** Limites effectives (null = illimité). */
export const limitsOf = (q) => Object.fromEntries(LIMIT_KEYS.map((k) => [k, Object.hasOwn(q.overrides, k) ? q.overrides[k] : (PLAN_LIMITS[q.plan]?.[k] ?? null)]));
export const levelOf = (used, limit) => (limit === null || limit === undefined ? "ok" : used >= limit ? "full" : used >= limit * WARN_AT ? "warn" : "ok");

/** Réglages manuels du support à conserver quand l'offre change (renouvellement, montée de palier) :
 *  on garde une dérogation qui dépasse la limite de la nouvelle offre (ou la même offre renouvelée) ; on abandonne celle que la nouvelle offre dépasse déjà,
 *  pour qu'une montée de palier ne soit jamais plafonnée par un ancien réglage. Une offre « custom » ne se transmet pas. */
export function keepOverrides(cur, newPlan) {
  if (!cur || cur.trial || cur.plan === "custom") return {};
  const out = {};
  for (const [k, v] of Object.entries(cur.overrides ?? {})) {
    if (cur.plan === newPlan) { out[k] = v; continue; }
    const base = k === "clients" ? (PLAN_CLIENTS[newPlan] ?? null) : (PLAN_LIMITS[newPlan]?.[k] ?? null);
    if (base !== null && (v === null || v > base)) out[k] = v;
  }
  return out;
}
