// BERKIOS GRAPHIC Studio — AutoBackend (v0.7.325).
// Toute application client-serveur créée dans le Studio est hébergée sur les serveurs BERKIOS : AutoBackend crée sa base PostgreSQL
// et ses routes REST (`/ab/<id>/v1/<ressource>`). Ce module (sans DOM, testable avec `node --test`) parle au plan de contrôle
// (`/admin/v1/autobackends`) avec la session du compte BERKIOS ; il ne manipule jamais d'adresse de base de données.
import { hostingCall, isValidAppId, slugifyAppId, savedServerUrl, type Connection } from "./hosting.ts";
import type { ProjectBackend } from "./model/project.ts";

export type BackendKind = "team" | "saas";
export type BackendMode = ProjectBackend["mode"];
export interface BackendPlan { id: string; kind: BackendKind; label: string; limit: number; price: number; dbMb: number; billing: Array<{ id: "monthly" | "yearly"; months: number; label: string; amountCents: number }> }
export interface BackendOffers { engines: Array<{ id: string; label: string; available: boolean }>; modes: Array<{ id: BackendMode; label: string }>; plans: BackendPlan[] }
export interface BackendAccess { state: "pending" | "active" | "grace" | "expired"; expiresAt: string | null; daysLeft: number | null }
export interface BackendRequest { id: string; backendId: string; plan: string; billing: string; amountCents: number; reference: string; phone: string; status: string }
export interface BackendRow { id: string; name: string; engine: string; plan: string; kind: BackendKind; status: string; access: BackendAccess; mode: BackendMode; url: string; updatedAt: string }
export interface BackendView extends BackendRow { label: string; limit: number; dbMb: number; provisioned: boolean; config: { connection: ProjectBackend["connection"]; sync: ProjectBackend["sync"] }; models: unknown[]; relations: unknown[]; pending: BackendRequest | null }
export interface BackendUsage { provisioned: boolean; kind: BackendKind; limit: number; used?: number; dbBytes?: number; dbLimitBytes?: number }
export interface BackendKey { id: string; name: string; role: "read" | "write" | "admin"; prefix: string; createdAt: string; lastUsed: string | null }
export interface BackendUser { id: string; email: string; name: string; role: string; client: string; active: boolean }
export interface BackendClient { id: string; name: string; active: boolean }

export const MODE_INFO: Record<BackendMode, { label: string; text: string }> = {
  direct: { label: "Serveur direct", text: "L'application lit et écrit toujours sur le serveur. Simple et toujours à jour ; elle exige une connexion." },
  "offline-first": { label: "Hors ligne d'abord", text: "L'application travaille sur ses données locales et les synchronise avec le serveur quand le réseau est là (file d'envoi + récupération des changements)." },
  dual: { label: "Double mode", text: "Bascule automatique entre le serveur (en ligne) et le local (hors ligne) grâce au connection_manager, avec synchronisation au retour du réseau." },
};
export const KIND_INFO: Record<BackendKind, { label: string; text: string; unit: string }> = {
  team: { label: "Personnelle ou entreprise", text: "Une application pour vous ou votre organisation : on fixe le nombre d'utilisateurs.", unit: "utilisateurs" },
  saas: { label: "SaaS", text: "Une application vendue à plusieurs clients, dont les données sont isolées : on fixe le nombre de clients.", unit: "clients" },
};
export const ENGINE_LABELS: Record<string, string> = { postgres: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB (NoSQL)" };
export const CONFLICT_LABELS: Record<ProjectBackend["sync"]["conflict"], string> = { "last-write-wins": "La modification la plus récente gagne", "server-wins": "Le serveur gagne", "client-wins": "L'application gagne" };

/** Grille de secours (affichage hors connexion) : la grille de référence est celle du serveur (`GET /autobackends/offers`). */
export const FALLBACK_PLANS: BackendPlan[] = [
  ["team-5", "team", "Équipe 5", 5, 5, 500], ["team-25", "team", "Équipe 25", 25, 15, 2048], ["team-100", "team", "Équipe 100", 100, 40, 10240], ["team-500", "team", "Équipe 500", 500, 120, 51200],
  ["saas-10", "saas", "SaaS 10 clients", 10, 15, 2048], ["saas-50", "saas", "SaaS 50 clients", 50, 40, 10240], ["saas-250", "saas", "SaaS 250 clients", 250, 100, 51200], ["saas-1000", "saas", "SaaS 1000 clients", 1000, 250, 204800],
].map(([id, kind, label, limit, price, dbMb]) => ({ id: id as string, kind: kind as BackendKind, label: label as string, limit: limit as number, price: price as number, dbMb: dbMb as number,
  billing: [{ id: "monthly" as const, months: 1, label: "mensuel", amountCents: (price as number) * 100 }, { id: "yearly" as const, months: 12, label: "annuel (−20 %)", amountCents: Math.round((price as number) * 12 * 0.8 * 100) }] }));

const enc = encodeURIComponent;
export const backendOffers = (c: Connection | null) => hostingCall<BackendOffers>(c, "GET", "/autobackends/offers");
export const backendList = (c: Connection | null) => hostingCall<BackendRow[]>(c, "GET", "/autobackends");
export const backendGet = (c: Connection | null, id: string) => hostingCall<BackendView>(c, "GET", `/autobackends/${enc(id)}`);
export interface BackendCreateInput { id: string; name: string; plan: string; billing: "monthly" | "yearly"; mode: BackendMode; config: { connection: ProjectBackend["connection"]; sync: ProjectBackend["sync"] }; models: unknown[]; relations: unknown[]; reference?: string; phone?: string }
export const backendCreate = (c: Connection | null, input: BackendCreateInput) => hostingCall<{ backend: BackendView; request: BackendRequest }>(c, "POST", "/autobackends", { ...input, engine: "postgres" });
export const backendSettings = (c: Connection | null, id: string, input: { name?: string; mode: BackendMode; config: { connection: ProjectBackend["connection"]; sync: ProjectBackend["sync"] } }) => hostingCall<BackendView>(c, "PUT", `/autobackends/${enc(id)}`, input);
export const backendPublishModels = (c: Connection | null, id: string, models: unknown[], relations: unknown[]) =>
  hostingCall<{ backend: BackendView; report: { created: string[]; altered: Array<{ table: string; added: string[] }>; warnings: string[] } | null }>(c, "PUT", `/autobackends/${enc(id)}/models`, { models, relations }, 120000);
export const backendRequestPlan = (c: Connection | null, id: string, input: { plan: string; billing: "monthly" | "yearly"; reference?: string; phone?: string }) => hostingCall<BackendRequest>(c, "POST", `/autobackends/${enc(id)}/request`, input);
export const backendUsage = (c: Connection | null, id: string) => hostingCall<BackendUsage>(c, "GET", `/autobackends/${enc(id)}/usage`, undefined, 30000);
export const backendKeys = (c: Connection | null, id: string) => hostingCall<BackendKey[]>(c, "GET", `/autobackends/${enc(id)}/keys`);
export const backendCreateKey = (c: Connection | null, id: string, name: string, role: BackendKey["role"]) => hostingCall<{ id: string; key: string; name: string; role: string }>(c, "POST", `/autobackends/${enc(id)}/keys`, { name, role });
export const backendRevokeKey = (c: Connection | null, id: string, keyId: string) => hostingCall<{ id: string }>(c, "DELETE", `/autobackends/${enc(id)}/keys/${enc(keyId)}`);
export const backendUsers = (c: Connection | null, id: string) => hostingCall<BackendUser[]>(c, "GET", `/autobackends/${enc(id)}/users`);
export const backendCreateUser = (c: Connection | null, id: string, input: { email: string; password: string; role: string; client?: string; name?: string }) => hostingCall<BackendUser>(c, "POST", `/autobackends/${enc(id)}/users`, input);
export const backendDeleteUser = (c: Connection | null, id: string, uid: string) => hostingCall<{ id: string }>(c, "DELETE", `/autobackends/${enc(id)}/users/${enc(uid)}`);
export const backendClients = (c: Connection | null, id: string) => hostingCall<BackendClient[]>(c, "GET", `/autobackends/${enc(id)}/clients`);
export const backendCreateClient = (c: Connection | null, id: string, input: { name: string; adminEmail?: string; adminPassword?: string }) => hostingCall<BackendClient>(c, "POST", `/autobackends/${enc(id)}/clients`, input);
export const backendDelete = (c: Connection | null, id: string) => hostingCall<{ id: string }>(c, "DELETE", `/autobackends/${enc(id)}`, undefined, 120000);

// ───────────── Aides pures ─────────────
export const backendIdFor = (name: string) => slugifyAppId(name);
export const isValidBackendId = (id: string) => isValidAppId(id) && !["admin", "api", "www", "server", "postgres", "template", "root", "berkios", "excelpro", "public", "default", "test", "demo", "system"].includes(id);
/** Adresse que l'application cliente utilise : `baseUrl` du fournisseur distant de l'ORM (les chemins `/v1/<ressource>` s'ajoutent). */
export const backendBaseUrl = (id: string, serverUrl = savedServerUrl()) => `${serverUrl.replace(/\/+$/, "")}/ab/${id}`;
export const fmtMoney = (cents: number) => `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;
export const fmtSize = (n: number) => (n < 1048576 ? `${Math.max(0, Math.round(n / 1024))} Ko` : n < 1073741824 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${(n / 1073741824).toFixed(2).replace(".", ",")} Go`);
export const fmtDb = (mb: number) => (mb >= 1024 ? `${mb / 1024} Go` : `${mb} Mo`);

export function plansOf(offers: BackendOffers | null, kind: BackendKind): BackendPlan[] { return (offers?.plans ?? FALLBACK_PLANS).filter((p) => p.kind === kind); }
export function planById(offers: BackendOffers | null, id: string): BackendPlan | null { return (offers?.plans ?? FALLBACK_PLANS).find((p) => p.id === id) ?? null; }
export function amountOf(plan: BackendPlan | null, billing: "monthly" | "yearly"): number { return plan?.billing.find((b) => b.id === billing)?.amountCents ?? 0; }

export interface WizardDraft {
  name: string; id: string; idTouched: boolean; engine: string; kind: BackendKind; plan: string; billing: "monthly" | "yearly"; mode: BackendMode;
  connection: ProjectBackend["connection"]; sync: ProjectBackend["sync"]; reference: string; phone: string;
}
export function newDraft(projectName: string): WizardDraft {
  return { name: projectName, id: backendIdFor(projectName), idTouched: false, engine: "postgres", kind: "team", plan: "team-5", billing: "monthly", mode: "direct",
    connection: { pingIntervalMs: 15000, timeoutMs: 8000, failuresBeforeOffline: 2, autoSwitch: true }, sync: { intervalMs: 30000, batchSize: 200, retryMs: 10000, conflict: "last-write-wins" }, reference: "", phone: "" };
}
/** Contrôles avant création : retourne la liste des problèmes (vide = prêt). */
export function draftProblems(d: WizardDraft, offers: BackendOffers | null, taken: string[] = []): string[] {
  const out: string[] = [];
  if (!d.name.trim()) out.push("Donnez un nom au serveur.");
  if (!isValidBackendId(d.id)) out.push("Identifiant : 3 à 40 caractères (minuscules, chiffres, tirets), commençant par une lettre.");
  else if (taken.includes(d.id)) out.push("Cet identifiant existe déjà dans votre compte.");
  if (d.engine !== "postgres") out.push("Seul PostgreSQL est disponible pour l'instant.");
  const p = planById(offers, d.plan);
  if (!p || p.kind !== d.kind) out.push(`Choisissez le nombre de ${KIND_INFO[d.kind].unit}.`);
  return out;
}
/** Résumé du projet à publier : uniquement modèles et relations. */
export function modelsOf(project: { dataModels?: unknown[]; dataRelations?: unknown[] }): { models: unknown[]; relations: unknown[] } {
  return { models: Array.isArray(project.dataModels) ? project.dataModels : [], relations: Array.isArray(project.dataRelations) ? project.dataRelations : [] };
}
export function backendConfigOf(d: WizardDraft, id = d.id): ProjectBackend {
  return { id, name: d.name.trim().slice(0, 80), engine: "postgres", kind: d.kind, plan: d.plan, mode: d.mode, connection: { ...d.connection }, sync: { ...d.sync } };
}
export function accessNotice(b: Pick<BackendView, "access" | "pending"> | null): { kind: "none" | "info" | "warn" | "bad"; text: string } | null {
  if (!b) return null;
  if (b.access.state === "pending") return { kind: "info", text: b.pending ? `En attente de validation de votre paiement de ${fmtMoney(b.pending.amountCents)} (demande ${b.pending.id}). La base de données est créée dès la validation.` : "Backend créé : envoyez votre demande de paiement pour l'activer." };
  if (b.access.state === "expired") return { kind: "bad", text: "L'abonnement a expiré : le serveur est hors ligne. Renouvelez-le pour le remettre en ligne (vos données sont conservées)." };
  if (b.access.state === "grace") return { kind: "warn", text: "L'abonnement a expiré : le serveur est en lecture seule quelques jours. Renouvelez-le." };
  if (b.access.daysLeft !== null && b.access.daysLeft <= 7) return { kind: "info", text: `L'abonnement expire dans ${b.access.daysLeft} jour(s).` };
  return null;
}
/** Fichier d'environnement à donner à l'application cliente (clé affichée une seule fois à la création). */
export function clientEnvText(id: string, key: string, mode: BackendMode, serverUrl = savedServerUrl()): string {
  return [`# BERKIOS AutoBackend — ${id}`, `BERKIOS_BACKEND_URL=${backendBaseUrl(id, serverUrl)}`, `BERKIOS_BACKEND_KEY=${key}`, `BERKIOS_BACKEND_MODE=${mode}`, "", "# Fournisseur distant de l'ORM : createRemoteProvider({ baseUrl: BERKIOS_BACKEND_URL, apiKey: BERKIOS_BACKEND_KEY })", ""].join("\n");
}
