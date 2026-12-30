// Vue « Excel Cloud » de la page Hébergement (v0.7.279) : importer un classeur Excel dans PostgreSQL, depuis le Studio.
// Tout s'exécute SUR LE SERVEUR (VPS) : le Studio téléverse le classeur et envoie des choix de mapping. Il ne connaît
// ni l'adresse ni les identifiants de PostgreSQL. Parcours : Classeur → Plan → Simulation → Importation.
import {
  CLOUD_STATE_LABELS, PG_TYPES, checkWorkbookFile, cloudCapabilities, cloudReportMarkdown, createCloudImport, deleteCloudImport, describeError, dryRunCloudImport,
  getCloudImport, isValidTenant, SENSITIVE_MODES, SENSITIVE_MODE_LABELS, type SensitiveMode, listCloudImports, startCloudImport, updateCloudImport, uploadWorkbook, verifyCloudSecret, withMapping, MAX_CLOUD_UPLOAD_FALLBACK,
  type CloudCapabilities, type CloudImport, type CloudOptions, type CloudReportSummary, type CloudRelation, type Connection,
} from "./hosting.ts";
import { esc, icon, relativeTime } from "./ui-kit.ts";

export interface CloudCtx { connection(): Connection | null; toast(message: string, kind?: "info" | "error" | "success"): void; rerender(): void; projectName(): string }

let ctx: CloudCtx;
let caps: CloudCapabilities | null = null;
let capsError = "";
let imp: CloudImport | null = null;
let past: Awaited<ReturnType<typeof listCloudImports>> = [];
let file: File | null = null;
let fileError = "";
let tenant = "";
let busy = "";
let pending: Partial<CloudOptions> | null = null;   // modifications de mapping/relations pas encore appliquées
let confirmed = false;
let verifyKey = "";   // la clé (non secrète) est conservée entre deux essais ; le mot de passe jamais
let verifyResult: { valid: boolean } | { error: string } | null = null; // jamais le secret saisi : il n'est lu que dans le champ, à l'envoi
let timer: ReturnType<typeof setInterval> | null = null;
let loaded = false;

export function initCloudView(c: CloudCtx) { ctx = c; }

const CODE_LABELS: Record<string, string> = {
  TYPE_MISMATCH: "Valeur du mauvais type", OUT_OF_RANGE: "Nombre hors limites", REQUIRED_VALUE_MISSING: "Valeur obligatoire absente", PRIMARY_KEY_MISSING: "Clé primaire absente",
  DUPLICATE_KEY_CONFLICT: "Même clé, contenu différent", DUPLICATE_ROW_IDENTICAL: "Ligne en double identique", DUPLICATE_ROW_CONTENT: "Contenu en double", ORPHAN_REFERENCE: "Référence à une ligne absente",
  CELL_ERROR: "Cellule en erreur (#N/A, #REF!…)", FORMULA_WITHOUT_CACHED_VALUE: "Formule sans valeur enregistrée", PRIMARY_KEY_EXISTS_IN_DATABASE: "Clé déjà présente en base",
  SENSITIVE_FIELD_REQUIRES_TRANSFORM: "Champ sensible : valeur non importée", PRIMARY_KEY_NEAR_DUPLICATE: "Clé quasi identique", GENERATED_KEY_WITH_REPEATED_IDENTIFIERS: "Identifiants répétés", VALUE_COERCED: "Valeur convertie",
};
const codeLabel = (c: string) => CODE_LABELS[c] ?? c;
const fmt = (n: number | undefined | null) => (n ?? 0).toLocaleString("fr-FR");

// ───────────── Cycle de vie ─────────────
export async function enterCloud() {
  if (!ctx.connection()) return;
  if (!tenant) tenant = "entreprise-001";
  if (!loaded) { loaded = true; await reload(); }
  if (imp?.state === "running") startPolling();
}
export function leaveCloud() { stopPolling(); }
export function resetCloud() { stopPolling(); caps = null; imp = null; past = []; file = null; pending = null; loaded = false; confirmed = false; verifyResult = null; busy = ""; }

async function reload() {
  const c = ctx.connection();
  try { caps = await cloudCapabilities(c); capsError = ""; } catch (e) { caps = null; capsError = describeError(e); }
  try { past = await listCloudImports(c); } catch { past = []; }
  ctx.rerender();
}
function startPolling() {
  if (timer || !imp) return;
  timer = setInterval(async () => {
    if (!imp || !ctx.connection()) return stopPolling();
    try {
      const next = await getCloudImport(ctx.connection(), imp.id);
      const was = imp.state; imp = next;
      if (next.state !== "running") { stopPolling(); if (was === "running") ctx.toast(next.state === "completed" ? "Importation terminée." : next.state === "interrupted" ? "Importation interrompue : vous pouvez la reprendre." : "L’importation a échoué : voir le détail.", next.state === "completed" ? "success" : "error"); void reload(); }
      ctx.rerender();
    } catch { /* connexion perdue momentanément : on réessaie au prochain tour */ }
  }, 1500);
}
function stopPolling() { if (timer) { clearInterval(timer); timer = null; } }

async function run<T>(key: string, job: () => Promise<T>, done?: (r: T) => void) {
  if (busy) return;
  busy = key; ctx.rerender();
  try { const r = await job(); done?.(r); } catch (e) { ctx.toast(describeError(e), "error"); }
  busy = ""; ctx.rerender();
}

// ───────────── Rendu ─────────────
export function cloudHtml(): string {
  const head = `<div class="hs-head"><div><h1>Excel Cloud</h1><p>Importez les lignes d’un classeur Excel dans PostgreSQL. Tout s’exécute sur votre serveur : le Studio ne voit jamais votre base de données.</p></div></div>`;
  return `${head}${banner()}${stepper()}${imp ? workspace(imp) : startPanel()}`;
}

function banner(): string {
  if (capsError) return `<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(capsError)}</span><button type="button" class="hs-btn" data-ec="reload">Réessayer</button></div>`;
  if (!caps) return `<div class="hs-alert info">${icon("server", 18)}<span>Vérification du serveur…</span></div>`;
  const out: string[] = [];
  if (!caps.analyzer) out.push(`<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span><b>La lecture des classeurs n’est pas installée sur le serveur.</b> Exécutez <code>npm install</code> dans <code>excel_engine/</code>, puis redémarrez <code>berkios-server</code>.</span></div>`);
  if (!caps.postgres.configured) out.push(`<div class="hs-alert warn">${icon("database", 18)}<span><b>Importation désactivée : PostgreSQL n’est pas configuré sur le serveur.</b> L’analyse, le plan et la simulation fonctionnent. Pour importer, définissez <code>BERKIOS_EXCELCLOUD_DATABASE_URL</code> et installez <code>pg</code>.</span></div>`);
  else if (!caps.postgres.reachable) out.push(`<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span><b>PostgreSQL ne répond pas depuis le serveur.</b> ${esc(caps.postgres.error ?? "")}</span><button type="button" class="hs-btn" data-ec="reload">Revérifier</button></div>`);
  return out.join("");
}

function stepIndex(): number {
  if (!imp) return 0;
  if (imp.state === "completed") return 4;
  if (imp.state === "running" || imp.state === "interrupted" || imp.state === "failed") return 3;
  return imp.dryRun && !pending ? 3 : imp.dryRun ? 2 : 1;
}
function stepper(): string {
  const labels = ["Classeur", "Plan", "Simulation", "Importation"], at = stepIndex();
  return `<ol class="ec-stepper" aria-label="Progression">${labels.map((l, i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}" ${i === at ? 'aria-current="step"' : ""}><span aria-hidden="true">${i < at ? icon("check", 14) : i + 1}</span>${l}</li>`).join("")}</ol>`;
}

// ─── Étape 1 : choisir le classeur
function startPanel(): string {
  const max = caps?.maxUploadBytes ?? MAX_CLOUD_UPLOAD_FALLBACK;
  const tenantOk = isValidTenant(tenant);
  const ready = !!file && !fileError && tenantOk && caps?.analyzer !== false && !busy;
  const previous = past.slice(0, 8);
  return `<div class="hs-two"><form class="hs-panel" data-ec-form="start" novalidate aria-labelledby="ec-s1">
      <h2 id="ec-s1">1. Choisir le classeur</h2>
      <label class="ec-drop ${file ? "has" : ""}" data-ec-drop>${icon("sheet", 28)}<span><b>${file ? esc(file.name) : "Déposez un classeur ici ou cliquez pour parcourir"}</b><small>${file ? `${(file.size / 1048576).toFixed(2)} Mo` : `.xlsx, .xlsm ou .xls · ${Math.round(max / 1048576)} Mo au maximum`}</small></span>
        <input type="file" accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-ec-file data-focus-key="ec-file"></label>
      ${fileError ? `<div class="hs-alert bad" role="alert">${icon("alert", 18)}<span>${esc(fileError)}</span></div>` : ""}
      <label class="hs-field">Identifiant de l’entreprise<input type="text" maxlength="40" spellcheck="false" autocomplete="off" data-ec-tenant data-focus-key="ec-tenant" value="${esc(tenant)}" aria-invalid="${!tenantOk}" aria-describedby="ec-tenant-h"><small id="ec-tenant-h" class="${tenantOk ? "" : "bad"}">${tenantOk ? "Un schéma PostgreSQL isolé est créé pour cette entreprise." : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre."}</small></label>
      <button type="submit" class="hs-btn primary lg" id="ec-analyze" ${ready ? "" : "disabled"}>${icon("upload", 16)}${busy === "analyze" ? "Envoi et analyse…" : "Envoyer et analyser"}</button>
      <p class="hs-note">Le classeur est envoyé sur votre serveur (HTTPS), jamais ailleurs. Les macros VBA ne sont pas exécutées. Aucune table n’est créée avant votre accord.</p>
    </form>
    <section class="hs-panel" aria-labelledby="ec-prev"><h2 id="ec-prev">Importations en cours ou passées</h2>
      ${previous.length ? `<ul class="ec-past">${previous.map((p) => { const st = CLOUD_STATE_LABELS[p.state]; return `<li><div><b>${esc(p.fileName)}</b><small>${esc(p.tenant)} · ${esc(relativeTime(p.updatedAt) || "")}</small></div><span class="hs-pill ${st.tone}"><i aria-hidden="true"></i>${st.label}</span><button type="button" class="hs-btn sm" data-ec="open" data-id="${esc(p.id)}">Ouvrir</button></li>`; }).join("")}</ul>` : `<p class="hs-note">Aucune importation pour l’instant.</p>`}
    </section></div>`;
}

// ─── Étapes 2 à 4
function effective(): CloudOptions { return { ...imp!.options, ...(pending ?? {}) } as CloudOptions; }

function workspace(v: CloudImport): string {
  const st = CLOUD_STATE_LABELS[v.state];
  const locked = v.state === "running" || v.state === "completed";
  return `<section class="ec-bar"><div><b>${esc(v.fileName)}</b><small>Entreprise <code>${esc(v.tenant)}</code> · schéma <code>${esc(v.plan.schema)}</code></small></div><span class="hs-pill ${st.tone}"><i aria-hidden="true"></i>${st.label}</span>
      <button type="button" class="hs-btn sm" data-ec="close">${icon("back", 14)}Autre classeur</button>${v.state === "running" ? "" : `<button type="button" class="hs-btn sm danger" data-ec="forget" ${busy ? "disabled" : ""}>${icon("trash", 14)}Supprimer le suivi</button>`}</section>
    ${v.error && v.state !== "completed" ? `<div class="hs-alert ${v.state === "interrupted" ? "warn" : "bad"}" role="alert">${icon("alert", 18)}<span>${esc(v.error)}</span></div>` : ""}
    ${planPanel(v, locked)}${simulationPanel(v, locked)}${importPanel(v)}`;
}

function diagnostics(v: CloudImport): string {
  const items = v.analysis.diagnostics.filter((d) => d.severity !== "info").slice(0, 8);
  const w = v.analysis.workbook;
  const notes = [w.vbaPresent ? "Le classeur contient des macros VBA : elles sont détectées, jamais exécutées ni importées." : "", w.formulaCount ? `${fmt(w.formulaCount)} formule(s) : seules les valeurs calculées enregistrées sont importées.` : "", w.brokenDefinedNameCount ? `${w.brokenDefinedNameCount} nom(s) défini(s) cassé(s) (#REF!).` : ""].filter(Boolean);
  if (!items.length && !notes.length) return "";
  return `<ul class="hs-checks">${items.map((d) => `<li class="${d.severity === "error" ? "blocker" : "warn"}">${icon("alert", 16)}<span>${d.sheet ? `<b>${esc(d.sheet)}</b> — ` : ""}${esc(d.message)}</span></li>`).join("")}${notes.map((n) => `<li class="warn">${icon("alert", 16)}<span>${esc(n)}</span></li>`).join("")}</ul>`;
}

function sensMode(opts: CloudOptions, sourceId: string, key: string, planned?: SensitiveMode | null): SensitiveMode {
  return opts.mapping[sourceId]?.fields?.[key]?.sensitiveMode ?? planned ?? "reject";
}

function planPanel(v: CloudImport, locked: boolean): string {
  const opts = effective();
  const dirty = !!pending;
  const tables = v.plan.tables.map((t, ti) => {
    const a = v.analysis.tables[ti];
    const wanted = opts.mapping[t.sourceId]?.primaryKeyField ?? (t.generatedPrimaryKey ? "" : t.primaryKey);
    const chosenPk = t.fields.find((f) => f.name === wanted || f.sourceHeader === wanted)?.name ?? "";
    const pkOptions = `<option value="" ${chosenPk === "" ? "selected" : ""}>Identifiant généré (UUID)</option>` + t.fields.map((f) => `<option value="${esc(f.name)}" ${f.name === chosenPk ? "selected" : ""}>${esc(f.name)}</option>`).join("");
    return `<details class="ec-table" ${v.plan.tables.length <= 3 ? "open" : ""}><summary><b>${esc(t.sourceSheet)}</b><span>→ <code>${esc(t.table)}</code></span><small>${fmt(a?.dataRowCount)} ligne(s) · ${t.fields.length} colonne(s)</small></summary>
      <label class="hs-field ec-pk">Clé primaire${t.generatedPrimaryKey ? " <em>(aucune clé détectée : un identifiant est généré)</em>" : ""}
        <select data-ec-pk="${esc(t.sourceId)}" ${locked ? "disabled" : ""}>${pkOptions}</select></label>
      <div class="ec-scroll"><table class="ec-grid"><thead><tr><th>Colonne Excel</th><th>Colonne PostgreSQL</th><th>Type</th><th></th></tr></thead><tbody>
      ${t.fields.map((f, fi) => { const key = a?.fields[fi]?.field ?? f.name; const chosen = opts.mapping[t.sourceId]?.fields?.[key]?.type ?? f.type; return `<tr><td>${esc(f.sourceHeader)} <small>${esc(a?.fields[fi]?.excelColumn ?? "")}</small></td><td><code>${esc(f.name)}</code></td>
        <td><select data-ec-type="${esc(t.sourceId)}" data-key="${esc(key)}" aria-label="Type de ${esc(f.sourceHeader)}" ${locked || f.sensitive ? "disabled" : ""}>${PG_TYPES.map((p) => `<option ${p === chosen ? "selected" : ""}>${p}</option>`).join("")}</select></td>
        <td>${f.sensitive ? `<span class="ec-tag sens" title="Champ sensible : choisissez comment traiter ses valeurs">${icon("lock", 12)}Sensible</span><select class="ec-sens" data-ec-sens="${esc(t.sourceId)}" data-key="${esc(key)}" aria-label="Traitement des valeurs de ${esc(f.sourceHeader)}" ${locked ? "disabled" : ""}>${SENSITIVE_MODES.map((m) => `<option value="${m}" ${m === sensMode(opts, t.sourceId, key, f.sensitiveMode) ? "selected" : ""}>${esc(SENSITIVE_MODE_LABELS[m])}</option>`).join("")}</select>` : ""}${a?.fields[fi]?.primaryKeyCandidate && !f.sensitive ? `<span class="ec-tag key">Clé candidate</span>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div></details>`;
  }).join("");
  const sensFields = v.plan.tables.flatMap((t, ti) => t.fields.map((f, fi) => ({ f, mode: sensMode(opts, t.sourceId, v.analysis.tables[ti]?.fields[fi]?.field ?? f.name, f.sensitiveMode) })).filter((x) => x.f.sensitive));
  const sensitive = sensFields.length > 0;
  const unresolved = sensFields.filter((x) => x.mode === "reject").length;
  const hashed = sensFields.some((x) => x.mode === "hash");
  return `<section class="hs-panel ec-section" aria-labelledby="ec-s2"><h2 id="ec-s2">2. Plan des tables <small>${v.plan.tables.length} table(s)</small></h2>
    <p class="hs-note">Relisez la correspondance feuilles → tables PostgreSQL. Les numéros, téléphones et codes restent en <code>TEXT</code> pour conserver les zéros initiaux.</p>
    ${diagnostics(v)}
    ${sensitive ? `<div class="hs-alert ${unresolved ? "warn" : "info"}">${icon("lock", 18)}<span><b>Champs sensibles détectés</b> (mots de passe…). ${unresolved ? `Par défaut, les lignes qui en contiennent sont <b>rejetées</b> : choisissez, pour chaque champ, de <b>hacher</b> la valeur ou de ne pas l’importer.` : `Aucune valeur sensible ne sera écrite en clair.`}${hashed ? ` Les valeurs hachées (scrypt, sel unique) ne peuvent plus être relues ; elles servent à vérifier un mot de passe. Le classeur en clair est <b>supprimé du serveur</b> à la fin de l’importation.` : ""}</span></div>` : ""}
    <div class="ec-tables">${tables}</div>
    ${relationsEditor(v, opts, locked)}
    ${locked ? "" : `<div class="ec-options"><label class="hs-field">Références à une ligne absente<select data-ec-opt="orphanPolicy"><option value="reject" ${opts.orphanPolicy === "reject" ? "selected" : ""}>Rejeter la ligne (recommandé)</option><option value="warn" ${opts.orphanPolicy === "warn" ? "selected" : ""}>Importer avec un avertissement</option></select></label>
      <label class="hs-check"><input type="checkbox" data-ec-opt="rejectIdenticalRows" ${opts.rejectIdenticalRows ? "checked" : ""}><span><b>Rejeter les lignes en double identiques</b><small>Sinon elles sont importées avec un avertissement.</small></span></label></div>`}
    ${dirty ? `<div class="hs-alert warn" role="status">${icon("alert", 18)}<span>Modifications non appliquées. La simulation précédente sera invalidée.</span><button type="button" class="hs-btn primary" data-ec="apply" ${busy ? "disabled" : ""}>${busy === "apply" ? "Application…" : "Appliquer et recalculer le plan"}</button><button type="button" class="hs-btn" data-ec="discard">Annuler</button></div>` : ""}
  </section>`;
}

function relationsEditor(v: CloudImport, opts: CloudOptions, locked: boolean): string {
  const name = (id: string) => v.plan.tables.find((t) => t.sourceId === id || t.table === id || t.sourceSheet === id);
  const label = (r: CloudRelation) => `${name(r.from.source)?.sourceSheet ?? r.from.source}.${r.from.field} → ${name(r.to.source)?.sourceSheet ?? r.to.source}`;
  const parents = v.plan.tables.filter((t) => !t.generatedPrimaryKey);
  const defaultChild = v.plan.tables.length > 1 ? 1 : 0; // par défaut : une feuille « enfant » qui référence la première
  const suggestions = (v.dryRun?.relations.suggestions ?? []).filter((s) => !opts.relations.some((r) => r.from.source === s.from.source && r.from.field === s.from.field && r.to.source === s.to.source));
  return `<div class="ec-rel"><h3>Relations entre feuilles</h3>
    ${opts.relations.length ? `<ul class="ec-past">${opts.relations.map((r, i) => `<li><div><b>${esc(label(r))}</b><small>Clé étrangère PostgreSQL, vérifiée avant pose</small></div>${locked ? "" : `<button type="button" class="hs-icon-btn" data-ec="rel-del" data-i="${i}" aria-label="Retirer la relation ${esc(label(r))}">×</button>`}</li>`).join("")}</ul>` : `<p class="hs-note">Aucune relation déclarée.${parents.length > 1 ? " Lancez la simulation : elle peut en proposer." : ""}</p>`}
    ${suggestions.length && !locked ? `<div class="hs-alert info">${icon("check", 18)}<span><b>Relations proposées</b> d’après le contenu des colonnes :<ul class="ec-sugg">${suggestions.map((s, i) => `<li>${esc(label(s))} <small>(${Math.round((s.coverage ?? 0) * 100)} % des valeurs trouvées${s.orphanValues ? `, ${s.orphanValues} orpheline(s)` : ""})</small> <button type="button" class="hs-btn sm" data-ec="rel-add-sugg" data-i="${i}">Ajouter</button></li>`).join("")}</ul></span></div>` : ""}
    ${locked || parents.length === 0 ? "" : `<div class="ec-reladd"><select data-ec-rel="child" aria-label="Feuille contenant la référence">${v.plan.tables.map((t, i) => `<option value="${esc(t.sourceId)}" ${i === defaultChild ? "selected" : ""}>${esc(t.sourceSheet)}</option>`).join("")}</select>
      <select data-ec-rel="field" aria-label="Colonne de référence">${v.plan.tables[defaultChild].fields.map((f) => `<option value="${esc(f.name)}">${esc(f.name)}</option>`).join("")}</select><span aria-hidden="true">→</span>
      <select data-ec-rel="parent" aria-label="Feuille référencée (sa clé primaire)">${parents.map((t) => `<option value="${esc(t.sourceId)}">${esc(t.sourceSheet)}</option>`).join("")}</select>
      <button type="button" class="hs-btn sm" data-ec="rel-add">Ajouter</button></div>`}</div>`;
}

function tiles(r: CloudReportSummary, imported: boolean): string {
  const s = r.summary;
  return `<div class="ec-tiles"><div><b>${fmt(s.rowsRead)}</b><span>lignes lues</span></div><div class="ok"><b>${fmt(imported ? s.rowsImported : s.rowsValid)}</b><span>${imported ? "importées" : "valides"}</span></div><div class="${s.rowsRejected ? "bad" : ""}"><b>${fmt(s.rowsRejected)}</b><span>rejetées</span></div><div class="${s.rowsWarned ? "warn" : ""}"><b>${fmt(s.rowsWarned)}</b><span>avertissements</span></div></div>`;
}
function verifyForm(v: CloudImport): string {
  const hashed = v.plan.tables.flatMap((t) => t.fields.filter((f) => f.sensitiveMode === "hash").map((f) => ({ t, f })));
  if (!hashed.length) return "";
  // Colonnes de recherche : clé primaire d'abord, puis les autres colonnes non protégées. Table à clé générée : pas de clé à fournir, on propose les colonnes.
  const lookups = [...new Map(hashed.map((x) => [x.t.table, x.t])).values()].flatMap((t) => [...t.fields].filter((f) => !f.sensitiveMode).sort((a, b) => Number(b.name === t.primaryKey && !t.generatedPrimaryKey) - Number(a.name === t.primaryKey && !t.generatedPrimaryKey)).map((f) => ({ value: `${t.table}|${f.name}`, label: `${t.table}.${f.name}${f.name === t.primaryKey && !t.generatedPrimaryKey ? " (clé primaire)" : ""}` })));
  const res = verifyResult ? ("error" in verifyResult ? `<div class="hs-alert bad" role="status">${icon("alert", 18)}<span>${esc(verifyResult.error)}</span></div>` : verifyResult.valid ? `<div class="hs-alert ok" role="status">${icon("check", 18)}<span><b>Mot de passe correct.</b></span></div>` : `<div class="hs-alert warn" role="status">${icon("lock", 18)}<span><b>Mot de passe incorrect</b> (ou utilisateur inconnu).</span></div>`) : "";
  return `<h3>Tester un mot de passe</h3><p class="hs-note">Vérifie une valeur contre l’empreinte stockée. 5 échecs consécutifs sur un même enregistrement bloquent les essais pendant 15 minutes.</p>
    <form class="ec-verify" data-ec-form="verify" autocomplete="off">
      <select id="ec-verify-field" aria-label="Champ haché">${hashed.map(({ t, f }) => `<option value="${esc(t.table)}|${esc(f.name)}">${esc(t.table)}.${esc(f.name)}</option>`).join("")}</select>
      <select id="ec-verify-by" aria-label="Rechercher l’enregistrement par">${lookups.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select>
      <input id="ec-verify-key" type="text" value="${esc(verifyKey)}" placeholder="Clé de l’enregistrement (ex. U001)" aria-label="Clé de l’enregistrement" maxlength="512" autocomplete="off">
      <input id="ec-verify-secret" type="password" placeholder="Mot de passe à tester" aria-label="Mot de passe à tester" maxlength="1024" autocomplete="new-password">
      <button type="submit" class="hs-btn" ${busy ? "disabled" : ""}>${busy === "verify" ? "Vérification…" : "Vérifier"}</button></form>${res}`;
}
function protectedNote(r: CloudReportSummary, imported: boolean): string {
  const p = r.protectedFields?.fields.filter((f) => f.mode !== "reject");
  if (!p?.length) return "";
  const parts = p.map((f) => `<code>${esc(f.table)}.${esc(f.field)}</code> : ${f.mode === "hash" ? `${fmt(f.valuesProtected)} valeur(s) ${imported ? "hachée(s)" : "à hacher"}` : "valeurs non importées"}`);
  return `<div class="hs-alert ok">${icon("lock", 18)}<span><b>Champs sensibles protégés.</b> ${parts.join(" · ")}. Aucune valeur en clair n’est écrite en base ni dans les rapports.</span></div>`;
}
function reportBody(r: CloudReportSummary, imported: boolean): string {
  const codes = Object.entries(r.summary.rejectionsByCode).sort((a, b) => b[1] - a[1]);
  return `${tiles(r, imported)}
    ${codes.length ? `<h3>Motifs de rejet</h3><ul class="ec-codes">${codes.map(([c, n]) => `<li><span>${esc(codeLabel(c))}</span><b>${fmt(n)}</b></li>`).join("")}</ul>` : `<div class="hs-alert ok">${icon("check", 18)}<span>Aucune ligne rejetée.</span></div>`}
    ${protectedNote(r, imported)}
    ${codes.some(([c]) => c === "SENSITIVE_FIELD_REQUIRES_TRANSFORM") ? `<div class="hs-alert warn">${icon("lock", 18)}<span>Des valeurs de champs sensibles ont été écartées volontairement : elles ne seront pas importées.</span></div>` : ""}
    <div class="ec-scroll"><table class="ec-grid"><thead><tr><th>Feuille</th><th>Table</th><th>Lues</th><th>Valides</th><th>Rejetées</th><th>Avert.</th>${imported ? "<th>Importées</th>" : ""}</tr></thead><tbody>
    ${r.tables.map((t) => `<tr><td>${esc(t.sheet)}</td><td><code>${esc(t.table)}</code></td><td>${fmt(t.rows.read)}</td><td>${fmt(t.rows.valid)}</td><td class="${t.rows.rejected ? "bad" : ""}">${fmt(t.rows.rejected)}</td><td>${fmt(t.rows.warnings)}</td>${imported ? `<td>${fmt(t.imported?.total)}</td>` : ""}</tr>`).join("")}</tbody></table></div>
    ${r.tables.filter((t) => t.rejected.items.length).map((t) => `<details class="ec-issues"><summary>${esc(t.sheet)} — ${fmt(t.rejected.total)} ligne(s) rejetée(s)</summary><ul>${t.rejected.items.map((i) => `<li><b>ligne ${i.excelRow}</b> ${esc(codeLabel(i.code))} <small>${esc(i.message)}</small></li>`).join("")}${t.rejected.total > t.rejected.items.length ? `<li class="more">… ${fmt(t.rejected.total - t.rejected.items.length)} autre(s) dans le rapport complet</li>` : ""}</ul></details>`).join("")}`;
}

function simulationPanel(v: CloudImport, locked: boolean): string {
  const canRun = !pending && !locked && !busy;
  return `<section class="hs-panel ec-section" aria-labelledby="ec-s3"><h2 id="ec-s3">3. Simulation <small>aucune écriture</small></h2>
    <p class="hs-note">Valide tout le classeur en mémoire sur le serveur : doublons, valeurs invalides, références orphelines. Rien n’est écrit dans PostgreSQL.</p>
    ${v.dryRun ? reportBody(v.dryRun, false) : ""}
    ${locked && v.dryRun ? "" : `<div class="hs-modal-actions start"><button type="button" class="hs-btn primary" data-ec="dry" ${canRun ? "" : "disabled"}>${icon("check", 16)}${busy === "dry" ? "Simulation en cours…" : v.dryRun ? "Relancer la simulation" : "Lancer la simulation"}</button>${v.dryRun ? `<button type="button" class="hs-btn" data-ec="md-dry">${icon("download", 15)}Rapport (.md)</button>` : ""}</div>`}
    ${pending && !locked ? `<p class="hs-note">Appliquez d’abord vos modifications de plan.</p>` : ""}</section>`;
}

function importPanel(v: CloudImport): string {
  const sim = v.dryRun;
  const done = v.state === "completed" && v.report;
  const pgOk = !!caps?.postgres.configured && caps.postgres.reachable;
  const p = v.progress;
  if (v.state === "running") {
    const pct = p && p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
    return `<section class="hs-panel ec-section" aria-labelledby="ec-s4"><h2 id="ec-s4">4. Importation en cours</h2>
      <div class="ec-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <p class="hs-note">${p ? `Table <code>${esc(p.table)}</code> : ${fmt(p.done)} / ${fmt(p.total)} ligne(s)` : "Création du schéma et préparation…"} Vous pouvez fermer cette page : le serveur continue. En cas d’interruption, l’importation reprend après le dernier lot validé.</p></section>`;
  }
  if (done && v.report) return `<section class="hs-panel ec-section ec-done" aria-labelledby="ec-s4"><h2 id="ec-s4">4. Importation terminée</h2>${reportBody(v.report, true)}
    ${v.report.verification.length ? `<h3>Contrôles</h3><ul class="hs-checks">${v.report.verification.map((c) => `<li class="${c.ok ? "ok" : "blocker"}">${icon(c.ok ? "check" : "alert", 16)}<span><code>${esc(c.table)}</code> : ${fmt(c.recordsMatchingRowMap)} / ${fmt(c.expected)} enregistrement(s) reliés à leur ligne Excel</span></li>`).join("")}${v.report.relations.foreignKeys.map((f) => `<li class="${f.status === "applied" ? "ok" : "warn"}">${icon(f.status === "applied" ? "check" : "alert", 16)}<span>Relation <code>${esc(f.child ?? "")}.${esc(f.field ?? "")}</code> → <code>${esc(f.parent ?? "")}</code> : ${f.status === "applied" ? "clé étrangère posée" : esc(f.reason ?? f.status)}</span></li>`).join("")}</ul>` : ""}
    ${verifyForm(v)}
    ${v.workbookPurged ? `<div class="hs-alert info">${icon("lock", 18)}<span>Le classeur contenant des valeurs sensibles a été <b>supprimé du serveur</b>. Pour importer de nouveau, téléversez-le une nouvelle fois.</span></div>` : ""}
    <div class="hs-modal-actions start"><button type="button" class="hs-btn" data-ec="md-final">${icon("download", 15)}Rapport (.md)</button></div></section>`;
  const resume = v.state === "interrupted" || (v.state === "failed" && !!v.dryRun);
  const n = sim?.summary.rowsValid ?? 0;
  const ready = !!sim && !pending && n > 0 && pgOk;
  return `<section class="hs-panel ec-section" aria-labelledby="ec-s4"><h2 id="ec-s4">4. Importation <small>écrit dans PostgreSQL</small></h2>
    ${!sim ? `<p class="hs-note">Lancez d’abord la simulation.</p>` : n === 0 ? `<div class="hs-alert bad">${icon("alert", 18)}<span>Aucune ligne valide à importer : corrigez le classeur ou le plan.</span></div>` : `
    <p>Le serveur va créer le schéma <code>${esc(v.plan.schema)}</code> (${v.plan.tables.length} table(s)) puis importer <b>${fmt(n)}</b> ligne(s) valide(s) par lots transactionnels. ${sim.summary.rowsRejected ? `<b>${fmt(sim.summary.rowsRejected)}</b> ligne(s) rejetée(s) ne seront pas importées.` : ""}</p>
    ${!pgOk ? `<div class="hs-alert warn">${icon("database", 18)}<span>L’importation n’est pas disponible : PostgreSQL n’est pas joignable depuis le serveur (voir plus haut).</span></div>` : ""}
    <label class="hs-check"><input type="checkbox" data-ec-confirm ${confirmed ? "checked" : ""} ${ready ? "" : "disabled"}><span><b>Je confirme l’importation dans le schéma <code>${esc(v.plan.schema)}</code></b><small>Les valeurs calculées sont importées ; les formules ne sont pas recréées.</small></span></label>
    <div class="hs-modal-actions start"><button type="button" class="hs-btn primary lg" data-ec="start" ${ready && confirmed && !busy ? "" : "disabled"}>${icon("rocket", 16)}${busy === "start" ? "Démarrage…" : resume ? "Reprendre l’importation" : `Importer ${fmt(n)} ligne(s)`}</button></div>`}</section>`;
}

// ───────────── Événements ─────────────
export function cloudInput(el: HTMLElement): boolean {
  if (el.matches("[data-ec-tenant]")) {
    tenant = (el as HTMLInputElement).value.trim().toLowerCase();
    const ok = isValidTenant(tenant), h = document.getElementById("ec-tenant-h");
    if (h) { h.className = ok ? "" : "bad"; h.textContent = ok ? "Un schéma PostgreSQL isolé est créé pour cette entreprise." : "3 à 40 caractères : minuscules, chiffres et tirets ; commence par une lettre."; }
    el.setAttribute("aria-invalid", String(!ok));
    const btn = document.getElementById("ec-analyze") as HTMLButtonElement | null;
    if (btn) btn.disabled = !(file && !fileError && ok && caps?.analyzer !== false && !busy);
    return true;
  }
  return false;
}

export function cloudChange(el: HTMLElement): boolean {
  if (el.matches("[data-ec-file]")) { pickFile((el as HTMLInputElement).files?.[0] ?? null); return true; }
  if (!imp) return false;
  if (el.matches("[data-ec-confirm]")) { confirmed = (el as HTMLInputElement).checked; ctx.rerender(); return true; }
  const cur = effective();
  if (el.matches("[data-ec-pk]")) { const v = (el as HTMLSelectElement).value; pending = { ...(pending ?? {}), mapping: withMapping(cur.mapping, el.dataset.ecPk!, { primaryKeyField: v || null }) }; ctx.rerender(); return true; }
  if (el.matches("[data-ec-sens]")) { pending = { ...(pending ?? {}), mapping: withMapping(cur.mapping, el.dataset.ecSens!, { field: { key: el.dataset.key!, sensitiveMode: (el as HTMLSelectElement).value as SensitiveMode } }) }; ctx.rerender(); return true; }
  if (el.matches("[data-ec-type]")) { pending = { ...(pending ?? {}), mapping: withMapping(cur.mapping, el.dataset.ecType!, { field: { key: el.dataset.key!, type: (el as HTMLSelectElement).value } }) }; ctx.rerender(); return true; }
  if (el.matches("[data-ec-opt]")) {
    const k = el.dataset.ecOpt as "orphanPolicy" | "rejectIdenticalRows";
    pending = { ...(pending ?? {}), [k]: k === "orphanPolicy" ? (el as HTMLSelectElement).value : (el as HTMLInputElement).checked } as Partial<CloudOptions>; ctx.rerender(); return true;
  }
  if (el.matches('[data-ec-rel="child"]')) { // adapte la liste des colonnes à la feuille choisie
    const t = imp.plan.tables.find((x) => x.sourceId === (el as HTMLSelectElement).value); const f = document.querySelector<HTMLSelectElement>('[data-ec-rel="field"]');
    if (t && f) f.innerHTML = t.fields.map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join("");
    return true;
  }
  return false;
}

export function pickFile(f: File | null) {
  file = f; fileError = f ? (checkWorkbookFile(f, caps?.maxUploadBytes ?? MAX_CLOUD_UPLOAD_FALLBACK) ?? "") : "";
  ctx.rerender();
}

export function cloudSubmit(kind: string): boolean {
  if (kind === "verify") { void verify(); return true; }
  if (kind !== "start") return false;
  void analyze();
  return true;
}

async function verify() {
  if (!imp || busy) return;
  const id = imp.id, c = ctx.connection();
  const sel = (document.getElementById("ec-verify-field") as HTMLSelectElement | null)?.value ?? "";
  const keyEl = document.getElementById("ec-verify-key") as HTMLInputElement | null, secretEl = document.getElementById("ec-verify-secret") as HTMLInputElement | null;
  const [table, field] = sel.split("|"), [byTable, by] = ((document.getElementById("ec-verify-by") as HTMLSelectElement | null)?.value ?? "").split("|"), key = keyEl?.value.trim() ?? "", secret = secretEl?.value ?? "";
  if (byTable !== table) { verifyResult = { error: "La colonne de recherche doit appartenir à la même table que le mot de passe." }; ctx.rerender(); return; }
  const planTable = imp.plan.tables.find((t) => t.table === table);
  verifyKey = key;
  if (!table || !field || !key || !secret) { verifyResult = { error: "Renseignez la clé de l’enregistrement et le mot de passe." }; ctx.rerender(); return; }
  busy = "verify"; verifyResult = null; ctx.rerender();
  try { verifyResult = await verifyCloudSecret(c, id, { table, field, key, secret, ...(planTable && (planTable.generatedPrimaryKey || by !== planTable.primaryKey) ? { by } : {}) }); }
  catch (e) { verifyResult = { error: describeError(e) }; }
  busy = ""; ctx.rerender();
  const again = document.getElementById("ec-verify-secret") as HTMLInputElement | null; if (again) again.value = ""; // le secret ne reste pas dans la page
}

async function analyze() {
  const c = ctx.connection();
  if (!file || fileError || !isValidTenant(tenant) || busy) return;
  const f = file;
  await run("analyze", async () => { const up = await uploadWorkbook(c, f, f.name); return createCloudImport(c, { workbookId: up.workbookId, tenant }); }, (v) => { imp = v; pending = null; confirmed = false; file = null; ctx.toast("Classeur analysé : relisez le plan.", "success"); void reload(); });
}

export function cloudClick(t: HTMLElement): boolean {
  const b = t.closest<HTMLElement>("[data-ec]");
  if (!b) return false;
  const c = ctx.connection(), a = b.dataset.ec;
  if (a === "reload") { void reload(); return true; }
  if (a === "open") { const id = b.dataset.id!; void run("open", () => getCloudImport(c, id), (v) => { imp = v; pending = null; confirmed = false; if (v.state === "running") startPolling(); }); return true; }
  if (a === "close") { stopPolling(); imp = null; pending = null; confirmed = false; ctx.rerender(); void reload(); return true; }
  if (!imp) return true;
  const id = imp.id;
  if (a === "forget") { if (!window.confirm("Supprimer le suivi de cette importation ? Les données déjà écrites dans PostgreSQL ne sont pas touchées.")) return true; void run("forget", () => deleteCloudImport(c, id), () => { imp = null; pending = null; ctx.toast("Suivi supprimé. Les données en base sont intactes.", "info"); void reload(); }); return true; }
  if (a === "apply") { const patch = pending!; void run("apply", () => updateCloudImport(c, id, patch), (v) => { imp = v; pending = null; confirmed = false; ctx.toast("Plan recalculé. Relancez la simulation.", "success"); }); return true; }
  if (a === "discard") { pending = null; ctx.rerender(); return true; }
  if (a === "dry") { void run("dry", () => dryRunCloudImport(c, id), (v) => { imp = v; confirmed = false; ctx.toast(`Simulation terminée : ${fmt(v.dryRun?.summary.rowsValid)} ligne(s) valide(s).`, "success"); }); return true; }
  if (a === "start") { void run("start", () => startCloudImport(c, id), (v) => { imp = v; confirmed = false; startPolling(); ctx.toast("Importation démarrée sur le serveur.", "info"); }); return true; }
  if (a === "md-dry" || a === "md-final") { void run("md", () => cloudReportMarkdown(c, id, a === "md-dry" ? "dry-run" : "final"), (text) => download(`${imp?.fileName ?? "classeur"}.${a === "md-dry" ? "simulation" : "import"}.md`, text)); return true; }
  const cur = effective();
  if (a === "rel-del") { const i = Number(b.dataset.i); pending = { ...(pending ?? {}), relations: cur.relations.filter((_, k) => k !== i) }; ctx.rerender(); return true; }
  if (a === "rel-add-sugg") { const s = (imp.dryRun?.relations.suggestions ?? []).filter((x) => !cur.relations.some((r) => r.from.source === x.from.source && r.from.field === x.from.field && r.to.source === x.to.source))[Number(b.dataset.i)]; if (s) { pending = { ...(pending ?? {}), relations: [...cur.relations, { from: s.from, to: s.to }] }; ctx.rerender(); } return true; }
  if (a === "rel-add") {
    const g = (k: string) => document.querySelector<HTMLSelectElement>(`[data-ec-rel="${k}"]`)?.value ?? "";
    const rel: CloudRelation = { from: { source: g("child"), field: g("field") }, to: { source: g("parent") } };
    if (!rel.from.source || !rel.from.field || !rel.to.source) return true;
    if (rel.from.source === rel.to.source) { ctx.toast("Une relation relie deux feuilles différentes.", "error"); return true; }
    if (cur.relations.some((r) => r.from.source === rel.from.source && r.from.field === rel.from.field && r.to.source === rel.to.source)) { ctx.toast("Cette relation existe déjà.", "info"); return true; }
    pending = { ...(pending ?? {}), relations: [...cur.relations, rel] }; ctx.rerender(); return true;
  }
  return false;
}

function download(name: string, text: string) {
  const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" })); link.download = name.replace(/[\\/:*?"<>|]+/g, "_");
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function cloudDrop(e: DragEvent): boolean {
  const zone = (e.target as HTMLElement).closest("[data-ec-drop]");
  if (!zone) return false;
  e.preventDefault();
  if (e.type === "drop") pickFile(e.dataTransfer?.files?.[0] ?? null);
  return true;
}
