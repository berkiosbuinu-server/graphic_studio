// Clés d'API : générées une fois, affichées une fois, seules leurs empreintes SHA-256 sont conservées.
import crypto from "node:crypto";

export const ROLES = ["read", "write", "admin"];
const RANK = { read: 1, write: 2, admin: 3 };
export const hasRole = (actual, needed) => (RANK[actual] || 0) >= (RANK[needed] || 99);

export const hashKey = (key) => crypto.createHash("sha256").update(String(key)).digest("hex");

/** → { key (à montrer une seule fois), record (à stocker) } */
export function generateKey(role, label = "") {
  if (!ROLES.includes(role)) throw new Error(`Rôle inconnu : ${role}`);
  const key = `bk_${role}_${crypto.randomBytes(24).toString("base64url")}`;
  return { key, record: { id: crypto.randomBytes(6).toString("hex"), role, label: String(label).slice(0, 80), sha256: hashKey(key), createdAt: new Date().toISOString() } };
}

/** Retrouve l'enregistrement dont l'empreinte correspond, en temps constant (pas de fuite par chronométrage). */
export function authenticate(records, presented) {
  if (!presented || typeof presented !== "string" || presented.length > 200) return null;
  const digest = Buffer.from(hashKey(presented), "hex");
  let found = null;
  for (const r of records) {
    const known = Buffer.from(String(r.sha256 || ""), "hex");
    if (known.length === digest.length && crypto.timingSafeEqual(known, digest)) found = r; // pas de break : durée indépendante de la position
  }
  return found;
}
