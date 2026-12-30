import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkbook, createWorkbookLink, loadXlsx } from "../excel-workbook.mjs";
import { createExcelRelay } from "../excel-relay.mjs";
import { buildFilePickerCommands } from "../folder-picker.mjs";

const fixture = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "liaison.xlsx");
const hasXlsx = await loadXlsx().then(() => true, () => false);

test("checkWorkbook refuse chemin relatif, mauvaise extension et fichier absent", async () => {
  assert.equal((await checkWorkbook("ventes.xlsx")).error, "workbook_path_not_absolute");
  assert.equal((await checkWorkbook(path.resolve("notes.txt"))).error, "workbook_extension");
  assert.equal((await checkWorkbook(path.resolve("absent-xyz.xlsx"))).error, "workbook_not_found");
  assert.equal((await checkWorkbook("")).error, "workbook_path_missing");
});

test("checkWorkbook accepte un classeur valide (guillemets tolérés)", async () => {
  const r = await checkWorkbook(`"${fixture}"`, { withSheets: false });
  assert.equal(r.ok, true); assert.equal(r.name, "liaison.xlsx"); assert.equal(r.locked, false);
});

test("lecture en arrière-plan, écriture refusée par défaut", { skip: !hasXlsx && "xlsx non installé" }, async () => {
  const link = createWorkbookLink();
  assert.equal((await link.setLink({ path: fixture, transport: "file" })).ok, true);
  const [r] = await link.execLocal([{ op: "read", sheet: "Ventes", address: "B2:C2" }]);
  assert.deepEqual(r.values, [[42, "ok"]]);
  await assert.rejects(link.execLocal([{ op: "write", sheet: "Ventes", address: "D4", values: [[1]] }]), { code: "write_not_allowed" });
});

test("le mode complément n'utilise jamais le fichier direct", async () => {
  const link = createWorkbookLink();
  await link.setLink({ path: fixture, transport: "addin" });
  assert.equal(link.ready(), false);
  await link.setLink({ path: fixture, transport: "auto" });
  assert.equal(link.ready(), true);
  await link.setLink({ path: "" });
  assert.equal(link.ready(), false);
});

test("le relais bascule sur le fichier direct quand aucun volet Excel n'est connecté", { skip: !hasXlsx && "xlsx non installé" }, async () => {
  const workbook = createWorkbookLink();
  const relay = createExcelRelay({ token: "t0k", workbook });
  const server = http.createServer((req, res) => relay.handleStudioRequest(req, res, new URL(req.url, "http://x")));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { Authorization: "Bearer t0k", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json() }; };
  try {
    assert.equal((await call("/api/excel/workbook/link", { path: fixture, transport: "auto" })).status, 200);
    const st = await call("/api/excel/status"); assert.equal(st.data.localReady, true);
    const ex = await call("/api/excel/exec", { ops: [{ op: "read", sheet: "Ventes", address: "B2" }] });
    assert.equal(ex.status, 200); assert.deepEqual(ex.data.results[0].values, [[42]]);
    assert.equal((await fetch(base + "/api/excel/workbook/status")).status, 401); // jeton obligatoire
  } finally { server.close(); }
});

test("sélecteur de fichier : filtres Excel sur chaque plateforme", () => {
  assert.match(buildFilePickerCommands("win32")[0].args.join(" "), /OpenFileDialog/);
  assert.match(buildFilePickerCommands("darwin")[0].args.join(" "), /choose file/);
  assert.match(buildFilePickerCommands("linux")[0].args.join(" "), /xlsx/);
});
