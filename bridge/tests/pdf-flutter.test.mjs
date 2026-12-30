import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { PDF_ACTIONS, PdfSession, formatAmount } from "../../pdflab/src/session.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dartPdf = path.join(root, "bridge", "runtime", "berkios_pdf.dart");

test("le Dart connaît tous les verbes de pdfLab (pris en charge ou refusés clairement)", async () => {
  const src = await readFile(dartPdf, "utf8");
  const check = checkDartStructure(src);
  assert.equal(check.ok, true, check.message);
  const aliases = new Set([...src.match(/static const Map<String, String> _aliases = \{([\s\S]*?)\n  \};/)[1].matchAll(/'([^']+)': '/g)].map((m) => m[1]));
  const unsupported = new Set([...src.match(/_unsupported = \{([\s\S]*?)\};/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const missing = [];
  for (const names of PDF_ACTIONS) for (const n of names) if (!aliases.has(n) && !unsupported.has(n) && n !== "apercu-url") missing.push(n);
  assert.deepEqual(missing, [], "verbes pdfLab absents du Dart");
  // Chaque verbe porté est réellement traité par le switch d'exec().
  const ids = new Set([...src.matchAll(/^\s+case '([a-z0-9]+)':/gm)].map((m) => m[1]));
  for (const id of new Set(Object.values(Object.fromEntries([...src.match(/_aliases = \{([\s\S]*?)\n  \};/)[1].matchAll(/'([^']+)': '([^']+)'/g)].map((m) => [m[1], m[2]]))))) assert.ok(ids.has(id), `exec() ne traite pas « ${id} »`);
});

test("l'interpréteur Dart route « pdf » vers l'hôte et l'application génère l'impression et le partage", async () => {
  const script = await readFile(path.join(root, "bridge", "runtime", "berkios_script.dart"), "utf8");
  assert.match(script, /Future<String\?> pdf\(String action, List<String> args\)/);
  assert.match(script, /case 'pdf': \{/);
  assert.match(script, /host\.pdf\(pdfAction/);
  assert.equal(checkDartStructure(script).ok, true);
  const dir = await mkdtemp(path.join(os.tmpdir(), "pdf-flutter-"));
  try {
    await generateFlutterProject({ schemaVersion: "1.2", mode: "standalone", name: "Recus", targets: ["android"], widgets: [{ id: "t", type: "label", name: "t", text: "x", x: 0, y: 0, width: 100, height: 30, visible: true }] }, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /import 'berkios_pdf\.dart';/);
    assert.match(main, /Future<String\?> pdf\(String action, List<String> args\) => _pdfSession\.exec\(action, args\)/);
    assert.match(main, /Printing\.layoutPdf\(onLayout: \(format\) async => bytes, name: name\)/);
    assert.match(main, /Printing\.sharePdf\(bytes: bytes, filename: name\)/);
    assert.equal(checkDartStructure(main).ok, true);
    assert.ok((await readFile(path.join(dir, "lib", "berkios_pdf.dart"), "utf8")).includes("class BerkiosPdfSession"));
    assert.match(await readFile(path.join(dir, "pubspec.yaml"), "utf8"), /pdf: \^3/);
    assert.match(await readFile(path.join(dir, "pubspec.yaml"), "utf8"), /printing:/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("reçu et ticket : mêmes montants et mêmes verbes des deux côtés", async () => {
  assert.equal(formatAmount(1234567.5), "1 234 567,50");
  assert.equal(formatAmount(15000), "15 000");
  assert.equal(formatAmount(-3.05), "-3,05");
  const s = new PdfSession();
  s.exec("ticket", ["Boutique Awa", "0012", "Pain;2;150|Eau;1;100,5", "FCFA", "Espèces"]);
  assert.ok(s.build().length > 500);
  const src = await readFile(dartPdf, "utf8");
  // Même règle de calcul (arrondi au centime) et mêmes libellés dans le Dart.
  assert.match(src, /total = \(\(qty \* unit\) \* 100\)\.round\(\) \/ 100/);
  for (const label of ["Désignation", "P.U.", "Montant", "TOTAL", "Merci de votre confiance."]) assert.ok(src.includes(label), label);
});
