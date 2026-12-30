// BERKIOS GRAPHIC Studio — hébergement de sites web (v0.7.308).
// Publie le site généré par le moteur « Site web (HTML) » sur le serveur BERKIOS (`/admin/v1/sites`).
// Pas de DOM : testable avec `node --test`. La connexion est celle de l'hébergement (session du compte BERKIOS).
import { hostingCall, isValidAppId, slugifyAppId, type Connection } from "./hosting.ts";

export const SITES_DOMAIN = "sites.berkios.online";
/** Page ExcelPro où l'on choisit l'offre, gère les variables d'environnement, les domaines et les versions. */
export const SITES_MANAGE_URL = "https://excelprofrontend-five.vercel.app";

export interface SiteAccess { state: "none" | "active" | "grace" | "expired"; expiresAt: string | null; daysLeft: number | null }
export interface SitePlan {
  plan: string | null; label: string | null; access: SiteAccess;
  limits: { sites: number; storageMb: number; versions: number; domains: number; env: boolean } | null;
  usage: { sites: number; storageBytes: number }; pending: { plan: string; amountCents: number; reference: string } | null;
}
export interface SiteRow { id: string; name: string; url: string; currentVersion: number | null; storageBytes: number; domains: string[]; updatedAt: string }
export interface SiteView extends SiteRow { versions: Array<{ n: number; current: boolean }>; deployed?: { version: number; files: number; bytes: number; ignored: number } }

const enc = encodeURIComponent;
export const sitePlan = (c: Connection | null) => hostingCall<SitePlan>(c, "GET", "/sites/me");
export const siteList = (c: Connection | null) => hostingCall<SiteRow[]>(c, "GET", "/sites");
export const siteCreate = (c: Connection | null, id: string, name: string) => hostingCall<SiteView>(c, "POST", "/sites", { id, name });
export const siteDeploy = (c: Connection | null, id: string, archive: Blob, note: string) =>
  hostingCall<SiteView>(c, "PUT", `/sites/${enc(id)}/deploy${note ? `?note=${enc(note.slice(0, 200))}` : ""}`, undefined, 300000, { raw: archive });

/** Identifiant de site proposé pour un nom de projet : même règle que le serveur (3 à 40 caractères, minuscules, chiffres, tirets). */
export const siteIdFor = (name: string) => slugifyAppId(name);
export const isValidSiteId = (id: string) => isValidAppId(id);
export const siteUrlOf = (id: string) => `https://${id}.${SITES_DOMAIN}`;

/** Archive ZIP (base64) renvoyée par le Bridge → Blob prêt à l'envoi. */
export function zipBlobFromBase64(b64: string): Blob {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "application/octet-stream" });
}

export const fmtBytes = (n: number) => (n < 1024 ? `${n} o` : n < 1048576 ? `${Math.round(n / 1024)} Ko` : n < 1073741824 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${(n / 1073741824).toFixed(2).replace(".", ",")} Go`);

/** Ce que l'utilisateur peut faire avec son offre, en une phrase (null = rien à signaler). */
export function planNotice(p: SitePlan): { kind: "none" | "info" | "warn" | "bad"; text: string } | null {
  if (p.access.state === "none") return { kind: "none", text: "Aucune offre d'hébergement de sites. Choisissez Starter (2 $/mois) ou Pro (10 $/mois) sur ExcelPro pour publier votre site." };
  if (p.access.state === "expired") return { kind: "bad", text: "Votre offre a expiré : vos sites sont hors ligne. Renouvelez-la pour les remettre en ligne." };
  if (p.access.state === "grace") return { kind: "warn", text: "Votre offre a expiré : vos sites restent en ligne quelques jours, sans possibilité de publier. Renouvelez-la." };
  if (p.access.daysLeft !== null && p.access.daysLeft <= 7) return { kind: "info", text: `Votre offre expire dans ${p.access.daysLeft} jour(s).` };
  return null;
}
export const canPublish = (p: SitePlan | null) => !!p && p.access.state === "active";

/** Peut-on créer un nouveau site avec cette offre ? */
export function canCreateSite(p: SitePlan | null, rows: SiteRow[]): boolean {
  return canPublish(p) && !!p?.limits && rows.length < p.limits.sites;
}
