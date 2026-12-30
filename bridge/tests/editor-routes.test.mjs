import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, symlink, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createEditorService, EDITOR_ROUTES } from "../editor-routes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const compilerBin = path.join(here, "..", "..", "compiler", "bin", "berkios.mjs");
const tmp = () => mkdtemp(path.join(os.tmpdir(), "bk-editor-"));
const BK = `langue français

application "Outil"
  type commande

commande saluer
  description "Dit bonjour"
  argument nom : texte, obligatoire
  option répétitions : nombre entier, par défaut 1
  action
    répéter répétitions fois
      afficher "Bonjour " et nom
`;
const MANIFEST = JSON.stringify({ name: "Outil", version: "1.0.0", entry: "src/main.bk", language: "fr", codeLanguage: "fr" });

async function setup(opts = {}) {
  const parent = await tmp();
  const svc = createEditorService({ compilerBin, ...opts });
  const call = async (route, body) => { const r = await svc.handle(route, body); return r; };
  const created = await call("/api/editor/project/create", { parent, name: "Mon Outil Génial", files: { "berkios.project.json": MANIFEST, "src/main.bk": BK } });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  return { svc, call, parent, root: created.body.root, cleanup: async () => { svc.dispose(); await rm(parent, { recursive: true, force: true }); } };
}
async function runToEnd(call, root, args = [], extra = {}) {
  const start = await call("/api/editor/run/start", { root, args, ...extra });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  let cursor = 0, out = "", err = "", last;
  for (let i = 0; i < 100; i++) {
    const p = await call("/api/editor/run/poll", { sessionId: start.body.sessionId, cursor, waitMs: 1000 });
    last = p.body; cursor = last.cursor;
    for (const e of last.events) (e.stream === "out" ? (out += e.text) : (err += e.text));
    if (last.status !== "running") break;
  }
  return { out, err, last, sessionId: start.body.sessionId };
}

test("routes : toutes sont déclarées et gérées", () => {
  const svc = createEditorService({ compilerBin });
  for (const r of EDITOR_ROUTES) assert.equal(svc.owns(r), true, r);
  assert.equal(svc.owns("/api/editor/inconnu"), false);
  assert.equal(svc.owns("/api/compile"), false);
  svc.dispose();
});

test("création de projet : nom assaini, dossier ouvert, refus si non vide, chemins dangereux refusés", async () => {
  const { call, parent, root, cleanup } = await setup();
  try {
    assert.equal(path.basename(root), "mon-outil-genial");
    assert.match(await readFile(path.join(root, "src", "main.bk"), "utf8"), /commande saluer/);
    const again = await call("/api/editor/project/create", { parent, name: "Mon Outil Génial", files: { "a.txt": "x" } });
    assert.equal(again.status, 409);
    for (const bad of ["../x.txt", "/abs.txt", "C:\\x.txt", "a/../../b"]) {
      const r = await call("/api/editor/project/create", { parent, name: "autre", files: { [bad]: "x" } });
      assert.equal(r.status, 400, bad);
    }
    assert.equal((await call("/api/editor/project/create", { parent: "relatif", name: "x", files: { "a": "b" } })).status, 400);
    assert.equal((await call("/api/editor/project/create", { parent, name: "   ", files: { "a": "b" } })).status, 400);
  } finally { await cleanup(); }
});

test("fichiers : arborescence, lecture, écriture, conflit, création, renommage, suppression", async () => {
  const { call, root, cleanup } = await setup();
  try {
    await mkdir(path.join(root, "node_modules", "x"), { recursive: true }); await mkdir(path.join(root, ".git"), { recursive: true });
    const tree = (await call("/api/editor/fs/tree", { root })).body;
    assert.deepEqual(tree.entries.map((e) => e.path), ["src", "src/main.bk", "berkios.project.json"]);
    const read = (await call("/api/editor/fs/read", { root, path: "src/main.bk" })).body;
    assert.equal(read.content, BK);
    const w1 = await call("/api/editor/fs/write", { root, path: "src/main.bk", content: BK + "\n// ok", expectedMtimeMs: read.mtimeMs });
    assert.equal(w1.status, 200);
    await new Promise((r) => setTimeout(r, 15));
    await writeFile(path.join(root, "src", "main.bk"), "modifié ailleurs");
    const conflict = await call("/api/editor/fs/write", { root, path: "src/main.bk", content: "x", expectedMtimeMs: w1.body.mtimeMs });
    assert.equal(conflict.status, 409); assert.equal(conflict.body.error, "conflict");
    assert.equal((await call("/api/editor/fs/create", { root, path: "src/lib/outils.bks", content: "// x" })).status, 200);
    assert.equal((await call("/api/editor/fs/create", { root, path: "src/lib/outils.bks" })).status, 409);
    assert.equal((await call("/api/editor/fs/create", { root, path: "docs", kind: "dir" })).status, 200);
    assert.equal((await call("/api/editor/fs/rename", { root, from: "src/lib/outils.bks", to: "src/utils.bks" })).status, 200);
    assert.equal((await call("/api/editor/fs/read", { root, path: "src/lib/outils.bks" })).status, 404);
    assert.equal((await call("/api/editor/fs/delete", { root, path: "src/utils.bks" })).status, 200);
    assert.equal((await call("/api/editor/fs/delete", { root, path: "docs" })).status, 200);
    await writeFile(path.join(root, "bin.dat"), Buffer.from([1, 0, 2]));
    assert.equal((await call("/api/editor/fs/read", { root, path: "bin.dat" })).status, 415);
    await writeFile(path.join(root, "gros.txt"), "x".repeat(2 * 1024 * 1024 + 1));
    assert.equal((await call("/api/editor/fs/read", { root, path: "gros.txt" })).status, 413);
  } finally { await cleanup(); }
});

test("confinement : .., chemins absolus, dossier non ouvert, lien symbolique sortant", async () => {
  const { call, parent, root, cleanup } = await setup();
  try {
    await writeFile(path.join(parent, "secret.txt"), "secret");
    for (const bad of ["../secret.txt", "/etc/passwd", "C:\\Windows\\win.ini", "src/../../secret.txt", "src//main.bk"]) {
      const r = await call("/api/editor/fs/read", { root, path: bad });
      assert.equal(r.status, 400, bad);
    }
    assert.equal((await call("/api/editor/fs/write", { root, path: "../hors.txt", content: "x" })).status, 400);
    assert.equal((await call("/api/editor/fs/read", { root: parent, path: "secret.txt" })).status, 403);
    assert.equal((await call("/api/editor/fs/read", { root: path.join(parent, "inexistant"), path: "a" })).status, 404);
    let linked = true;
    try { await symlink(parent, path.join(root, "lien"), "dir"); } catch { linked = false; }
    if (linked) {
      assert.equal((await call("/api/editor/fs/read", { root, path: "lien/secret.txt" })).status, 403);
      assert.equal((await call("/api/editor/fs/write", { root, path: "lien/nouveau.txt", content: "x" })).status, 403);
      assert.equal((await call("/api/editor/fs/tree", { root })).body.entries.some((e) => e.path.startsWith("lien")), false);
    }
    assert.equal((await call("/api/editor/fs/delete", { root, path: "." })).status, 400);
  } finally { await cleanup(); }
});

test("sélecteur de dossier : ouvre le dossier choisi, annulation sans effet", async () => {
  const dir = await tmp();
  try {
    let answer = { path: dir };
    const svc = createEditorService({ compilerBin, pickFolder: async () => answer });
    const picked = await svc.handle("/api/editor/project/pick", {});
    assert.equal(picked.status, 200);
    assert.equal((await svc.handle("/api/editor/fs/tree", { root: picked.body.path })).status, 200);
    answer = { path: null };
    assert.deepEqual((await svc.handle("/api/editor/project/pick", {})).body, { path: null, cancelled: true });
    assert.equal((await svc.handle("/api/editor/project/close", { root: dir })).status, 200);
    assert.equal((await svc.handle("/api/editor/fs/tree", { root: dir })).status, 403);
    svc.dispose();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("exécution réelle : application commande avec arguments (vrai CLI BERKIOS)", async () => {
  const { call, root, cleanup } = await setup();
  try {
    const r = await runToEnd(call, root, ["Alice", "--repetitions=2"]);
    assert.equal(r.last.status, "exited"); assert.equal(r.last.exitCode, 0);
    assert.equal(r.out, "Bonjour Alice\nBonjour Alice\n");
    const missing = await runToEnd(call, root, []);
    assert.equal(missing.last.exitCode, 2); assert.match(missing.err, /Argument manquant/);
  } finally { await cleanup(); }
});

test("exécution réelle : programme Core", async () => {
  const { call, root, cleanup } = await setup();
  try {
    await writeFile(path.join(root, "berkios.project.json"), JSON.stringify({ name: "C", version: "1.0.0", entry: "src/main.bks", language: "fr", codeLanguage: "fr" }));
    await writeFile(path.join(root, "src", "main.bks"), 'fonction principal() -> Int\n  afficher "salut"\n  retourner 3\n');
    const r = await runToEnd(call, root);
    assert.equal(r.last.status, "exited"); assert.match(r.out, /salut/); assert.equal(r.last.exitCode, 3);
  } finally { await cleanup(); }
});

test("exécution : refus sans manifeste, arguments invalides", async () => {
  const { call, parent, root, cleanup } = await setup();
  try {
    await rm(path.join(root, "berkios.project.json"));
    assert.equal((await call("/api/editor/run/start", { root })).body.error, "no_manifest");
    await writeFile(path.join(root, "berkios.project.json"), MANIFEST);
    for (const args of ["texte", [1], ["a\u0000b"], new Array(101).fill("x")]) assert.equal((await call("/api/editor/run/start", { root, args })).status, 400);
    assert.equal((await call("/api/editor/run/poll", { sessionId: "inconnue" })).status, 404);
    assert.equal((await call("/api/editor/run/stop", { sessionId: "inconnue" })).status, 404);
  } finally { await cleanup(); }
});

// Faux compilateur : permet de tester arrêt, délai, plafond de sortie et fuite d'environnement sans attendre le vrai CLI.
async function fakeCompiler(dir, script) { const f = path.join(dir, "fake.mjs"); await writeFile(f, script); return f; }

test("exécution : arrêt demandé, délai dépassé, plafond de sortie, jeton non transmis", async () => {
  const dir = await tmp();
  try {
    const fake = await fakeCompiler(dir, `
      const mode = process.argv[3 + 1] ?? "";
      process.stdout.write("début\\n");
      if (process.env.BERKIOS_BRIDGE_TOKEN) process.stdout.write("FUITE\\n");
      if (mode === "flood") { const chunk = "x".repeat(65536); const t = setInterval(() => process.stdout.write(chunk), 1); }
      else if (mode === "quick") process.exit(0);
      else setInterval(() => {}, 1000);`);
    process.env.BERKIOS_BRIDGE_TOKEN = "secret-test";
    const root = await tmp(); await writeFile(path.join(root, "berkios.project.json"), MANIFEST);
    const svc = createEditorService({ compilerBin: fake, maxSessions: 2 });
    await svc.handle("/api/editor/project/open", { root });
    const call = (r, b) => svc.handle(r, b);
    const poll = async (id, until) => { let cursor = 0, text = "", last; for (let i = 0; i < 60; i++) { last = (await call("/api/editor/run/poll", { sessionId: id, cursor, waitMs: 500 })).body; cursor = last.cursor; text += last.events.map((e) => e.text).join(""); if (until(last)) break; } return { last, text }; };

    const quick = (await call("/api/editor/run/start", { root, args: ["quick"] })).body;
    const q = await poll(quick.sessionId, (l) => l.status !== "running");
    assert.equal(q.last.status, "exited"); assert.match(q.text, /début/); assert.doesNotMatch(q.text, /FUITE/);

    const a = (await call("/api/editor/run/start", { root, args: ["wait"] })).body;
    const b = (await call("/api/editor/run/start", { root, args: ["wait"] })).body;
    assert.equal((await call("/api/editor/run/start", { root, args: ["wait"] })).status, 429);
    assert.equal((await call("/api/editor/run/stop", { sessionId: a.sessionId })).status, 200);
    const sa = await poll(a.sessionId, (l) => l.status !== "running");
    assert.equal(sa.last.status, "killed");
    await call("/api/editor/run/stop", { sessionId: b.sessionId });
    await poll(b.sessionId, (l) => l.status !== "running");

    const t = (await call("/api/editor/run/start", { root, args: ["wait"], timeoutSec: 1 })).body;
    const st = await poll(t.sessionId, (l) => l.status !== "running");
    assert.equal(st.last.status, "timeout"); assert.match(st.text, /délai de 1 s/);

    const f = (await call("/api/editor/run/start", { root, args: ["flood"] })).body;
    const sf = await poll(f.sessionId, (l) => l.status !== "running");
    assert.equal(sf.last.status, "killed"); assert.match(sf.text, /tronquée/);
    assert.ok(sf.text.length < 1.2 * 1024 * 1024);
    svc.dispose(); await rm(root, { recursive: true, force: true });
  } finally { delete process.env.BERKIOS_BRIDGE_TOKEN; await rm(dir, { recursive: true, force: true }); }
});

test("info : compilateur disponible", async () => {
  const svc = createEditorService({ compilerBin });
  const r = await svc.handle("/api/editor/info", {});
  assert.equal(r.body.compilerAvailable, true);
  svc.dispose();
});
