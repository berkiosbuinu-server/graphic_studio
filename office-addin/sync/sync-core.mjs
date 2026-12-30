/**
 * BERKIOS Excel Sync — noyau client indépendant d'Office.js.
 * Gère les snapshots, le journal local, la détection des conflits et le protocole HTTP.
 * Le stockage et le transport sont injectés pour permettre les tests et les hôtes Office.
 */
const FORMAT = "berkios-excel-sync-snapshot";
const VERSION = 1;

function stable(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function assertSnapshot(snapshot) {
  if (!snapshot || snapshot.format !== FORMAT || snapshot.version !== VERSION ||
      typeof snapshot.workbookId !== "string" || !Array.isArray(snapshot.sheets)) {
    throw new TypeError("Snapshot BERKIOS Excel invalide.");
  }
  for (const sheet of snapshot.sheets) {
    if (!sheet || typeof sheet.name !== "string" || !Array.isArray(sheet.values)) {
      throw new TypeError("Feuille invalide dans le snapshot.");
    }
  }
  return snapshot;
}

/** Produit un snapshot compact ; les formules sont conservées séparément des valeurs calculées. */
export function createSnapshot({ workbookId, sheets, capturedAt = new Date().toISOString() }) {
  if (!workbookId || !Array.isArray(sheets)) throw new TypeError("workbookId et sheets sont requis.");
  return {
    format: FORMAT, version: VERSION, workbookId: String(workbookId),
    capturedAt, sheets: sheets.map(s => ({
      name: String(s.name), address: String(s.address || ""),
      values: clone(s.values || []), formulas: clone(s.formulas || []),
      rowCount: (s.values || []).length,
      columnCount: Math.max(0, ...(s.values || []).map(r => Array.isArray(r) ? r.length : 0))
    }))
  };
}

function sheetMap(snapshot) {
  return new Map(snapshot.sheets.map(s => [s.name, s]));
}

/** Diff cellule par cellule. Les adresses A1 sont calculées sans dépendance externe. */
export function diffSnapshots(base, local) {
  assertSnapshot(base); assertSnapshot(local);
  if (base.workbookId !== local.workbookId) throw new Error("Les snapshots ne concernent pas le même classeur.");
  const oldSheets = sheetMap(base), newSheets = sheetMap(local), changes = [];
  const names = new Set([...oldSheets.keys(), ...newSheets.keys()]);
  for (const name of names) {
    const a = oldSheets.get(name), b = newSheets.get(name);
    if (!a || !b) {
      changes.push({ type: a ? "sheet-deleted" : "sheet-added", sheet: name, before: a || null, after: b || null });
      continue;
    }
    const rows = Math.max(a.values.length, b.values.length);
    for (let r = 0; r < rows; r++) {
      const ar = a.values[r] || [], br = b.values[r] || [];
      const cols = Math.max(ar.length, br.length);
      for (let c = 0; c < cols; c++) {
        const before = ar[c] === undefined ? null : ar[c];
        const after = br[c] === undefined ? null : br[c];
        const af = (a.formulas[r] || [])[c] || null;
        const bf = (b.formulas[r] || [])[c] || null;
        if (stable(before) !== stable(after) || af !== bf) {
          changes.push({ type: "cell", sheet: name, row: r + 1, column: c + 1,
            address: `${columnName(c + 1)}${r + 1}`, before, after, beforeFormula: af, afterFormula: bf });
        }
      }
    }
  }
  return changes;
}
function columnName(n) {
  let s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Trois voies : unchanged, safe local change, concurrent conflict. */
export function reconcileChanges(base, local, remote) {
  assertSnapshot(base); assertSnapshot(local); assertSnapshot(remote);
  const localChanges = diffSnapshots(base, local);
  const remoteChanges = diffSnapshots(base, remote);
  const remoteByCell = new Map(remoteChanges.filter(c => c.type === "cell").map(c => [`${c.sheet}!${c.address}`, c]));
  const safe = [], conflicts = [];
  for (const change of localChanges) {
    if (change.type !== "cell") { conflicts.push({ ...change, reason: "structure-change-requires-review" }); continue; }
    const other = remoteByCell.get(`${change.sheet}!${change.address}`);
    if (!other) safe.push(change);
    else if (stable(change.after) === stable(other.after) && change.afterFormula === other.afterFormula) {
      safe.push({ ...change, alreadyAppliedRemotely: true });
    } else conflicts.push({ local: change, remote: other, reason: "same-cell-edited-concurrently" });
  }
  return { safe, conflicts, remoteChanges, localChanges };
}

export function createMemoryQueue(initial = []) {
  let items = clone(initial);
  return {
    list: () => clone(items),
    enqueue: item => { items.push({ ...clone(item), queuedAt: item.queuedAt || new Date().toISOString() }); return items.length; },
    remove: id => { const before = items.length; items = items.filter(x => x.id !== id); return before - items.length; },
    replace: next => { items = clone(next); }
  };
}

/**
 * Client synchronisation HTTP. Le serveur doit fournir les routes décrites dans
 * BERKIOS_EXCEL_SYNC.md. Le transport reçoit {method,url,headers,body}.
 */
export function createSyncClient({ baseUrl, token, transport, queue, deviceId }) {
  if (!baseUrl || typeof transport !== "function" || !queue) throw new TypeError("baseUrl, transport et queue sont requis.");
  const root = `${String(baseUrl).replace(/\/+$/, "")}/api/v1/excel-sync`;
  async function call(method, path, body) {
    const response = await transport({ method, url: `${root}${path}`, headers: {
      "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {})
    }, body });
    if (!response || response.status < 200 || response.status >= 300) {
      const error = new Error(response?.data?.error?.message || `Erreur serveur (${response?.status || 0}).`);
      error.status = response?.status || 0; error.code = response?.data?.error?.code || "NETWORK";
      error.details = response?.data?.error?.details; throw error;
    }
    return response.data;
  }
  return {
    status: () => call("GET", "/status"),
    connect: workbook => call("POST", "/workbooks/connect", { workbook }),
    pull: workbookId => call("GET", `/workbooks/${encodeURIComponent(workbookId)}/changes`),
    push: async ({ workbookId, baseVersion, changes, snapshotHash }) => {
      const entry = { id: `${deviceId || "device"}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        workbookId, baseVersion, changes: clone(changes), snapshotHash, deviceId: deviceId || "unknown" };
      try { return await call("POST", `/workbooks/${encodeURIComponent(workbookId)}/changes`, entry); }
      catch (error) {
        if (!error.status || error.status >= 500) { queue.enqueue(entry); return { queued: true, id: entry.id, reason: "offline" }; }
        throw error;
      }
    },
    flush: async () => {
      const pending = queue.list(), results = [];
      for (const entry of pending) {
        const result = await call("POST", `/workbooks/${encodeURIComponent(entry.workbookId)}/changes`, entry);
        queue.remove(entry.id); results.push({ id: entry.id, result });
      }
      return results;
    },
    history: workbookId => call("GET", `/workbooks/${encodeURIComponent(workbookId)}/history`),
    conflicts: workbookId => call("GET", `/workbooks/${encodeURIComponent(workbookId)}/conflicts`),
    resolve: (workbookId, conflictId, resolution) =>
      call("POST", `/workbooks/${encodeURIComponent(workbookId)}/conflicts/${encodeURIComponent(conflictId)}/resolve`, { resolution })
  };
}
