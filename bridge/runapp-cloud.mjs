/**
 * Service cloud ExcelPro (API /api/v1/runtime) : publication du paquet .runapp d'un projet importé d'Excel,
 * pour que les builds « site » et Flutter exécutent le VBA/les macros tels quels, sans traduction.
 */
import { buildRunAppPackage } from "../excel_engine/src/runapp-package.mjs";

export const DEFAULT_CLOUD_URL = "https://excelpro-api.berkios.online";

const cleanUrl = (u) => String(u || DEFAULT_CLOUD_URL).replace(/\/+$/, "");

/** Publie le paquet ; renvoie {appId, cloudUrl}. Le jeton ExcelPro n'est jamais écrit dans le build. */
export async function publishRunAppToCloud(project, { cloudUrl, token, fetchImpl = globalThis.fetch } = {}) {
  const base = cleanUrl(cloudUrl);
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base)) throw new Error("Adresse du service ExcelPro invalide (HTTPS requis).");
  const pkg = buildRunAppPackage(project);
  const form = new FormData();
  form.append("file", new Blob([pkg.buffer], { type: "application/zip" }), "application.runapp");
  const res = await fetchImpl(`${base}/api/v1/runtime/apps`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  let payload = null; try { payload = await res.json(); } catch {}
  if (!res.ok || !payload?.app_id) throw new Error(`Publication RunApp refusée par le service ExcelPro (${payload?.detail || `HTTP ${res.status}`}).`);
  return { appId: payload.app_id, cloudUrl: base };
}

/**
 * Configuration d'exécution d'un build : null si le projet n'est pas un projet RunApp.
 * `body.runtime` = { cloudUrl?, appId?, token? } ; sans appId ni jeton, le build est généré mais signale qu'il n'est pas publié.
 */
export async function resolveRuntimeConfig(project, runtime, deps = {}) {
  if (!project?.runApp) return null;
  const cloudUrl = cleanUrl(runtime?.cloudUrl);
  if (runtime?.appId) return { cloudUrl, appId: String(runtime.appId), published: false };
  if (runtime?.token) return { ...(await publishRunAppToCloud(project, { cloudUrl, token: runtime.token, ...deps })), published: true };
  return { cloudUrl, appId: null, published: false,
    warning: "Projet RunApp : le paquet n'a pas été publié sur le service ExcelPro (connexion requise) ; les macros VBA ne s'exécuteront pas dans ce build tant que l'application n'est pas publiée." };
}
