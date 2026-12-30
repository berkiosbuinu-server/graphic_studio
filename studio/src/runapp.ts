/**
 * RunApp côté Studio : les clics et événements des composants appellent le runtime (VBA exécuté tel quel).
 * Aucune traduction : le Studio ne fait que retoucher les composants et appliquer le rapport d'exécution.
 *
 * Hôte :
 *  - application construite : `window.__BERKIOS_RUNAPP__ = { url, token }` (injecté par le moteur natif / site) ;
 *  - Studio : hôte local lancé par le Bridge (`/api/runapp/start`) ou service cloud ExcelPro.
 */
import { RunAppRuntimeClient } from "../../excel_engine/src/runtime-client.mjs";

export interface RunAppAction { engine: string; type: string; entry: string }
export interface RunAppChange { sheet: string; cell: string; after: unknown; formula?: string | null }
export interface RunAppReport {
  status: string; messages?: string[]; changes?: RunAppChange[]; active_sheet?: string | null; forms_shown?: string[]; controls?: Record<string, unknown>; error?: string;
  /** Instructions que le runtime n'a pas su exécuter : à signaler, jamais ignorées en silence. */
  ignored?: unknown[]; parse_errors?: unknown[];
}
declare global { interface Window { __BERKIOS_RUNAPP__?: { url: string; token: string } } }

/** Un projet RunApp ne doit jamais être exécuté par le moteur de traduction. */
export function isRunAppProject(project: { runApp?: { execution?: { transpileVba?: boolean } } } | null | undefined): boolean {
  return Boolean(project?.runApp) && project!.runApp!.execution?.transpileVba === false;
}

let client: RunAppRuntimeClient | null = null;
export function setRunAppClient(c: RunAppRuntimeClient | null): void { client = c; }

/** Client de l'hôte injecté par l'application construite (null si absent). */
export function runAppClient(): RunAppRuntimeClient | null {
  if (client) return client;
  const injected = typeof window !== "undefined" ? window.__BERKIOS_RUNAPP__ : undefined;
  if (injected?.url && injected.token) client = RunAppRuntimeClient.local({ url: injected.url, runnerToken: injected.token });
  return client;
}

/** Exécute l'action d'un composant (macro VBA d'origine). */
export async function runRuntimeAction(action: RunAppAction | undefined, opts: { controls?: Record<string, unknown> } = {}): Promise<RunAppReport> {
  const c = runAppClient();
  if (!c) return { status: "unavailable", error: "Environnement d’exécution RunApp indisponible : le VBA ne peut pas être exécuté ici." };
  if (!action) return { status: "noop" };
  return (await c.executeAction(action, opts)) as RunAppReport;
}

type Sheet = { name: string; cells: Record<string, any> };
/** Applique les cellules modifiées par le runtime au classeur affiché (sans recalcul local : le runtime est la référence). */
export function applyRunAppChanges(sheets: Sheet[], changes: RunAppChange[] | undefined): number {
  let n = 0;
  for (const ch of changes || []) {
    const sheet = sheets.find((s) => s.name === ch.sheet); if (!sheet) continue;
    const key = ch.cell.toUpperCase(); const old = sheet.cells[key] || {};
    const type = typeof ch.after === "number" ? "n" : typeof ch.after === "boolean" ? "b" : "s";
    sheet.cells[key] = { ...old, type, value: ch.formula ? { value: ch.after, formula: ch.formula, execution: "excel-runtime" } : ch.after };
    n++;
  }
  return n;
}

/** Rapport de compatibilité VBA/formules produit par le runtime (analyse statique, avant tout build). */
export interface CompatIssue { severity: string; code: string; line?: number; item?: string; message: string }
export interface CompatProcedure { module: string; name: string; kind?: string; line?: number; status: "ok" | "partial" | "unsupported"; issues: CompatIssue[] }
export interface CompatReport {
  version?: number; ready: boolean;
  summary: { procedures: number; ok: number; partial: number; unsupported: number; formulas?: number; formula_functions_unsupported?: number; formula_cells_affected?: number };
  procedures: CompatProcedure[];
  formulas?: { unsupported: { function: string; count: number; cells?: string[] }[] };
  notes?: string[];
}

/** Demande le rapport au Bridge (ou, à défaut, au service cloud via `fetcher`). Renvoie null si indisponible. */
export async function fetchCompatReport(post: (route: string, body: unknown) => Promise<{ ok: boolean; data: Record<string, any> }>, project: unknown): Promise<CompatReport | null> {
  try { const r = await post("/api/runapp/compat", { project }); return r.ok ? (r.data as unknown as CompatReport) : null; } catch { return null; }
}

/** Résumé d'une ligne ; liste les procédures à problème (non prises en charge d'abord). */
export function compatSummaryLines(r: CompatReport, max = 12): { headline: string; lines: string[] } {
  const s = r.summary;
  const bad = r.procedures.filter((p) => p.status !== "ok").sort((a, b) => (a.status === b.status ? 0 : a.status === "unsupported" ? -1 : 1));
  const fn = r.formulas?.unsupported ?? [];
  const lines = bad.slice(0, max).map((p) => `${p.status === "unsupported" ? "✗" : "△"} ${p.module}.${p.name} — ${p.issues[0]?.message ?? ""}${p.issues.length > 1 ? ` (+${p.issues.length - 1})` : ""}`);
  if (bad.length > max) lines.push(`… et ${bad.length - max} autre(s) procédure(s)`);
  for (const f of fn.slice(0, max)) lines.push(`ƒ ${f.function} — ${f.count} cellule(s)`);
  const headline = r.ready
    ? `Compatibilité VBA : ${s.procedures} procédure(s), toutes prises en charge${s.procedures - s.ok ? ` (${s.partial} avec réserves)` : ""}.`
    : `Compatibilité VBA : ${s.unsupported} procédure(s) non prise(s) en charge, ${s.partial} partielle(s) sur ${s.procedures}${s.formula_functions_unsupported ? `, ${s.formula_functions_unsupported} fonction(s) de formule inconnue(s)` : ""}.`;
  return { headline, lines };
}
