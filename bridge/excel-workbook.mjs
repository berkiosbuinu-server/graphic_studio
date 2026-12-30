// Classeur de liaison du mode Excel (v0.7.283).
//
// Le Studio demande le chemin d'un classeur (.xlsx / .xlsm / .xls) à la création d'un projet en mode
// Excel. Ce module le valide puis permet au Bridge — qui tourne déjà en local — de lire (et, si
// l'utilisateur l'autorise, d'écrire) ses cellules EN ARRIÈRE-PLAN : Excel n'est pas lancé et aucune
// connexion Internet n'est nécessaire.
//
// Trois façons d'utiliser le classeur (champ `transport`) :
//  - "auto"  : volet Office (complément) si Excel est ouvert et connecté, sinon fichier direct ;
//  - "addin" : volet Office uniquement (Excel ouvert) ;
//  - "file"  : fichier direct uniquement (arrière-plan, hors ligne).
//
// Sécurité : seul un chemin absolu vers un fichier d'extension Excel est accepté ; aucune commande
// n'est construite à partir du chemin ; le jeton Bearer du Bridge reste obligatoire (voir excel-relay).
//
// Limite connue : la bibliothèque SheetJS (édition communautaire) ne conserve pas la mise en forme
// ni les images/graphiques à l'écriture. C'est pourquoi l'écriture en arrière-plan est désactivée par
// défaut, exige l'accord explicite de l'utilisateur et crée une copie « .berkios-bak » à la première
// écriture de chaque session. La lecture, elle, ne modifie jamais le fichier.
import { stat, readFile, writeFile, rename, copyFile, access, rm } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pickFile } from "./folder-picker.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const WORKBOOK_EXTENSIONS = new Set([".xlsx", ".xlsm", ".xls"]);
export const TRANSPORTS = ["auto", "addin", "file"];
const MAX_BYTES = 100 * 1024 * 1024;
const MAX_READ_CELLS = 100000;
const MAX_WRITE_CELLS = 10000;

let xlsxPromise = null;
/** Charge SheetJS : installé à côté du Bridge, sinon celui de excel_engine (déjà une dépendance du projet). */
export function loadXlsx() {
  if (!xlsxPromise) {
    xlsxPromise = (async () => {
      const candidates = [
        () => import("xlsx"),
        () => import(pathToFileURL(path.resolve(here, "..", "excel_engine", "node_modules", "xlsx", "xlsx.mjs")).href),
      ];
      for (const attempt of candidates) {
        try { const mod = await attempt(); return mod.default && mod.default.utils ? mod.default : mod; } catch { /* suivant */ }
      }
      throw Object.assign(new Error("La bibliothèque de lecture Excel (xlsx) est introuvable. Lancez « npm install » dans excel_engine."), { code: "xlsx_missing" });
    })();
    xlsxPromise.catch(() => { xlsxPromise = null; });
  }
  return xlsxPromise;
}

const fail = (error, message, extra = {}) => ({ ok: false, error, message, ...extra });

/** Valide un chemin de classeur. Retourne { ok, path, name, ext, size, locked, writable, sheets? } ou { ok:false, error, message }. */
export async function checkWorkbook(value, { withSheets = true } = {}) {
  if (typeof value !== "string" || !value.trim()) return fail("workbook_path_missing", "Indiquez le chemin du classeur Excel.");
  const raw = value.trim().replace(/^"(.*)"$/, "$1");
  if (raw.includes("\0") || raw.length > 1024) return fail("workbook_path_invalid", "Chemin de classeur invalide.");
  if (!path.isAbsolute(raw)) return fail("workbook_path_not_absolute", "Le chemin doit être complet (ex. C:\\Classeurs\\ventes.xlsx).");
  const resolved = path.resolve(raw);
  const ext = path.extname(resolved).toLowerCase();
  if (!WORKBOOK_EXTENSIONS.has(ext)) return fail("workbook_extension", "Le fichier doit être un classeur Excel : .xlsx, .xlsm ou .xls.");
  let info;
  try { info = await stat(resolved); } catch { return fail("workbook_not_found", "Ce fichier n'existe pas.", { path: resolved }); }
  if (!info.isFile()) return fail("workbook_not_file", "Ce chemin n'est pas un fichier.");
  if (info.size > MAX_BYTES) return fail("workbook_too_large", "Classeur trop volumineux (maximum 100 Mo).");
  try { await access(resolved, constants.R_OK); } catch { return fail("workbook_not_readable", "Le classeur n'est pas lisible (droits insuffisants).") }
  let writable = true;
  try { await access(resolved, constants.W_OK); } catch { writable = false; }
  // Excel pose un fichier « ~$nom.xlsx » à côté du classeur tant qu'il est ouvert.
  let locked = false;
  try { await access(path.join(path.dirname(resolved), `~$${path.basename(resolved)}`), constants.F_OK); locked = true; } catch { /* pas verrouillé */ }
  const out = { ok: true, path: resolved, name: path.basename(resolved), ext, size: info.size, locked, writable };
  if (withSheets) {
    try {
      const XLSX = await loadXlsx();
      const wb = XLSX.read(await readFile(resolved), { type: "buffer", bookSheets: true });
      out.sheets = wb.SheetNames.slice(0, 200);
    } catch (e) {
      if (e?.code === "xlsx_missing") out.sheets = null;
      else return fail("workbook_unreadable", `Impossible d'ouvrir ce classeur : ${e?.message || e}. Est-il protégé par un mot de passe ou corrompu ?`);
    }
  }
  return out;
}

const quoteSheet = (name) => (/^[A-Za-z0-9_]+$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

function pickSheet(wb, requested) {
  if (requested) {
    if (!wb.SheetNames.includes(requested)) throw Object.assign(new Error(`Feuille « ${requested} » introuvable dans le classeur lié.`), { code: "sheet_not_found" });
    return requested;
  }
  const idx = Number(wb.Workbook?.Views?.[0]?.activeTab);
  return wb.SheetNames[Number.isInteger(idx) && idx >= 0 && idx < wb.SheetNames.length ? idx : 0];
}

function cellValue(cell) {
  if (!cell || cell.v === undefined || cell.v === null) return null;
  if (cell.t === "n") return Number.isFinite(cell.v) ? cell.v : null;
  if (cell.t === "b") return Boolean(cell.v);
  if (cell.t === "d") return cell.w ?? (cell.v instanceof Date ? cell.v.toISOString() : String(cell.v));
  if (cell.t === "e") return cell.w ?? "#ERREUR";
  return String(cell.v).slice(0, 32767);
}

function readRange(XLSX, wb, op) {
  const sheet = pickSheet(wb, op.sheet);
  const ws = wb.Sheets[sheet];
  const range = XLSX.utils.decode_range(op.address.toUpperCase());
  const rows = range.e.r - range.s.r + 1; const cols = range.e.c - range.s.c + 1;
  if (rows * cols > MAX_READ_CELLS) throw Object.assign(new Error(`Plage trop grande (maximum ${MAX_READ_CELLS} cellules).`), { code: "range_too_large" });
  const values = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row = [];
    for (let c = range.s.c; c <= range.e.c; c++) row.push(cellValue(ws?.[XLSX.utils.encode_cell({ r, c })]));
    values.push(row);
  }
  return { address: `${quoteSheet(sheet)}!${op.address.toUpperCase()}`, values };
}

function writeRange(XLSX, wb, op) {
  const sheet = pickSheet(wb, op.sheet);
  const ws = wb.Sheets[sheet];
  const start = XLSX.utils.decode_range(op.address.toUpperCase()).s;
  const ref = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : { s: { r: start.r, c: start.c }, e: { r: start.r, c: start.c } };
  op.values.forEach((row, dr) => row.forEach((value, dc) => {
    const r = start.r + dr; const c = start.c + dc; const addr = XLSX.utils.encode_cell({ r, c });
    if (value === null) delete ws[addr];
    else if (typeof value === "boolean") ws[addr] = { t: "b", v: value };
    else if (typeof value === "number") ws[addr] = { t: "n", v: value };
    else if (typeof value === "string" && value.length > 1 && value[0] === "=") ws[addr] = { t: "n", f: value.slice(1) };
    else ws[addr] = { t: "s", v: String(value) };
    if (r > ref.e.r) ref.e.r = r; if (c > ref.e.c) ref.e.c = c;
    if (r < ref.s.r) ref.s.r = r; if (c < ref.s.c) ref.s.c = c;
  }));
  ws["!ref"] = XLSX.utils.encode_range(ref);
}

export function createWorkbookLink() {
  /** @type {{ path: string, name: string, transport: string, allowWrite: boolean } | null} */
  let link = null;
  let queue = Promise.resolve();
  let readCache = null; // { key, wb }
  const backedUp = new Set();

  const ready = () => Boolean(link) && link.transport !== "addin";
  const describe = () => (link ? { path: link.path, name: link.name, transport: link.transport, allowWrite: link.allowWrite } : null);

  async function setLink({ path: value, transport, allowWrite }) {
    if (typeof value === "string" && !value.trim()) { link = null; readCache = null; return { ok: true, link: null }; }
    const check = await checkWorkbook(value, { withSheets: true });
    if (!check.ok) return check;
    link = {
      path: check.path, name: check.name,
      transport: TRANSPORTS.includes(transport) ? transport : "auto",
      allowWrite: allowWrite === true,
    };
    readCache = null;
    return { ok: true, link: describe(), check };
  }

  async function loadForRead(file) {
    const info = await stat(file);
    const key = `${file}|${info.mtimeMs}|${info.size}`;
    if (readCache?.key === key) return readCache.wb;
    const XLSX = await loadXlsx();
    const wb = XLSX.read(await readFile(file), { type: "buffer", cellDates: false });
    readCache = { key, wb };
    return wb;
  }

  async function run(ops) {
    if (!link) throw Object.assign(new Error("Aucun classeur n'est lié au projet."), { code: "workbook_not_linked" });
    const check = await checkWorkbook(link.path, { withSheets: false });
    if (!check.ok) throw Object.assign(new Error(check.message), { code: check.error });
    const XLSX = await loadXlsx();
    const writes = ops.filter((op) => op.op === "write");
    if (!writes.length) {
      const wb = await loadForRead(link.path);
      return ops.map((op) => readRange(XLSX, wb, op));
    }
    if (!link.allowWrite) throw Object.assign(new Error("L'écriture en arrière-plan n'est pas autorisée pour ce classeur. Activez-la dans « Connexion au classeur »."), { code: "write_not_allowed" });
    if (check.locked) throw Object.assign(new Error("Le classeur est ouvert dans Excel : fermez-le ou utilisez le complément Office pour écrire."), { code: "workbook_locked" });
    if (!check.writable) throw Object.assign(new Error("Le classeur est en lecture seule."), { code: "workbook_read_only" });
    const cells = writes.reduce((n, op) => n + op.values.reduce((m, row) => m + row.length, 0), 0);
    if (cells > MAX_WRITE_CELLS) throw Object.assign(new Error(`Trop de cellules (maximum ${MAX_WRITE_CELLS}).`), { code: "too_many_cells" });
    // Relecture fraîche (avec styles et macros conservables) : jamais le cache de lecture.
    readCache = null;
    const wb = XLSX.read(await readFile(link.path), { type: "buffer", cellStyles: true, bookVBA: check.ext === ".xlsm", cellDates: false });
    const results = ops.map((op) => {
      if (op.op === "write") { writeRange(XLSX, wb, op); return { ok: true }; }
      return readRange(XLSX, wb, op);
    });
    if (!backedUp.has(link.path)) { await copyFile(link.path, `${link.path}.berkios-bak`); backedUp.add(link.path); }
    const bookType = check.ext === ".xls" ? "biff8" : check.ext === ".xlsm" ? "xlsm" : "xlsx";
    const buffer = XLSX.write(wb, { bookType, type: "buffer", bookVBA: check.ext === ".xlsm", cellStyles: true });
    const tmp = `${link.path}.berkios-tmp`;
    try { await writeFile(tmp, buffer); await rename(tmp, link.path); }
    catch (e) { await rm(tmp, { force: true }).catch(() => {}); throw Object.assign(new Error(`Écriture impossible : ${e?.message || e}`), { code: "write_failed" }); }
    return results;
  }

  /** Exécute des opérations validées (voir validateOps) ; les opérations sont sérialisées. */
  function execLocal(ops) {
    const task = queue.then(() => run(ops));
    queue = task.catch(() => {});
    return task;
  }

  /** Routes /api/excel/workbook/* (le jeton Bearer a déjà été contrôlé par l'appelant). */
  async function handle({ req, res, url, cors, json, readJson }) {
    const route = url.pathname.replace(/^\/api\/excel\/workbook/, "");
    if (req.method === "GET" && route === "/status") return json(res, 200, { ok: true, link: describe(), ready: ready() }, cors);
    if (req.method !== "POST") return json(res, 404, { error: "not_found" }, cors);
    let body;
    try { body = await readJson(req, 16 * 1024); } catch { return json(res, 400, { ok: false, error: "invalid_request" }, cors); }
    if (route === "/pick") {
      const initial = typeof body?.initial === "string" && path.isAbsolute(body.initial) ? path.dirname(body.initial) : "";
      return json(res, 200, await pickFile({ title: "BERKIOS — Choisir le classeur Excel de liaison", initial }), cors);
    }
    if (route === "/check") {
      const out = await checkWorkbook(body?.path);
      return json(res, out.ok ? 200 : 400, out, cors);
    }
    if (route === "/link") {
      const out = await setLink({ path: body?.path, transport: body?.transport, allowWrite: body?.allowWrite });
      return json(res, out.ok ? 200 : 400, out, cors);
    }
    return json(res, 404, { error: "not_found" }, cors);
  }

  return { ready, describe, setLink, execLocal, handle };
}
