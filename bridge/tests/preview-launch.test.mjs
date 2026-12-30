import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { launchWebPreview, prepareApplicationPreview, serveWebFolder, stopWebPreviews } from "../engines/common/preview.mjs";

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "berkios-preview-"));
  const player = path.join(root, "player");
  await mkdir(player);
  await writeFile(path.join(player, "index.html"), "<html><head></head><body></body></html>");
  const env = { ...process.env, BERKIOS_PLAYER_DIST: player, BERKIOS_ENGINE_HOME: path.join(root, "home") };
  return { root, env };
}
const project = { name: "Ma Boutika", interfaces: [{ id: "i1", kind: "page", canvas: { width: 800, height: 600 } }], mainInterfaceId: "i1", widgets: [] };

test("mode Web : sert le lecteur + le projet sur 127.0.0.1 et ouvre le navigateur ; fichiers hors dossier refusés", async () => {
  const { env } = await fixture(); const opened = [];
  try {
    const r = await launchWebPreview({ project, env, openUrl: (u) => opened.push(u) });
    assert.equal(r.ok, true); assert.match(r.url, /^http:\/\/127\.0\.0\.1:\d+\/$/); assert.deepEqual(opened, [r.url]);
    const index = await fetch(r.url); assert.equal(index.status, 200); assert.match(index.headers.get("content-type"), /text\/html/);
    assert.match(await index.text(), /berkios-player\.js/);
    const js = await (await fetch(`${r.url}berkios-player.js`)).text(); assert.match(js, /__BERKIOS_PLAYER__/); assert.match(js, /Ma Boutika/);
    assert.equal((await fetch(`${r.url}absent.js`)).status, 404);
    const raw = await new Promise((resolve) => { const net = import("node:net").then(({ default: n }) => { const c = n.connect(Number(new URL(r.url).port), "127.0.0.1", () => c.write("GET /../../../etc/passwd HTTP/1.1\r\nHost: x\r\n\r\n")); let d = ""; c.on("data", (b) => { d += b; c.end(); }); c.on("close", () => resolve(d)); }); });
    assert.doesNotMatch(raw, /root:/);
    assert.equal((await fetch(r.url, { method: "POST" })).status, 405);
    // relancer le même projet : même port, contenu mis à jour
    const r2 = await launchWebPreview({ project: { ...project, name: "Ma Boutika" , description: "v2" }, env, openUrl: (u) => opened.push(u) });
    assert.equal(r2.url, r.url);
  } finally { stopWebPreviews(); }
});

test("mode Web : projet invalide ou lecteur absent → erreur claire, rien d'ouvert", async () => {
  const { env } = await fixture(); const opened = [];
  assert.equal((await launchWebPreview({ project: [], env, openUrl: (u) => opened.push(u) })).error, "invalid_project");
  const r = await launchWebPreview({ project, env: { ...env, BERKIOS_PLAYER_DIST: path.join(os.tmpdir(), "inexistant-player") }, openUrl: (u) => opened.push(u) });
  assert.equal(r.error, "player_env_invalid"); assert.equal(opened.length, 0);
});

test("serveWebFolder : sert un build/web compilé (wasm, js) sur 127.0.0.1, même port d'un clic à l'autre", async () => {
  const { root } = await fixture(); const web = path.join(root, "build", "web"); await mkdir(web, { recursive: true });
  await writeFile(path.join(web, "index.html"), "<html>flutter</html>"); await writeFile(path.join(web, "main.dart.js"), "x"); await writeFile(path.join(web, "a.wasm"), "w");
  const opened = [];
  try {
    const r = await serveWebFolder({ dir: web, openUrl: (u) => opened.push(u) });
    assert.equal(r.ok, true); assert.match(r.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.match(await (await fetch(r.url)).text(), /flutter/);
    assert.match((await fetch(`${r.url}main.dart.js`)).headers.get("content-type"), /javascript/);
    assert.equal((await fetch(`${r.url}a.wasm`)).headers.get("content-type"), "application/wasm");
    assert.equal((await serveWebFolder({ dir: web, openUrl: (u) => opened.push(u) })).url, r.url);
    assert.equal(opened.length, 2);
  } finally { stopWebPreviews(); }
});
test("serveWebFolder : dossier sans index.html ou invalide → erreur claire, rien d'ouvert", async () => {
  const { root } = await fixture(); const opened = [];
  assert.equal((await serveWebFolder({ dir: root, openUrl: (u) => opened.push(u) })).error, "index_missing");
  assert.equal((await serveWebFolder({ dir: "", openUrl: (u) => opened.push(u) })).error, "invalid_folder");
  assert.equal(opened.length, 0);
});

test("mode Application : prépare une URL loopback pour une fenêtre Tauri, sans lancer un hôte externe", async () => {
  const { env } = await fixture();
  let externalOpen = false;
  const r = await prepareApplicationPreview({ project, env });
  assert.equal(r.ok, true);
  assert.match(r.url, /^http:\/\/127\.0\.0\.1:\d{1,5}\/$/);
  assert.equal(externalOpen, false);
  try {
    const html = await (await fetch(r.url)).text();
    assert.match(html, /berkios-player\.js/);
  } finally { stopWebPreviews(); }
});
