import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { startDesktopEmulator, tunnelUrl } = require("../runtime/emulator.cjs");

 test("extrait les URL des fournisseurs de tunnel connus", () => {
  assert.equal(tunnelUrl("Tunnel ready https://abc-123.trycloudflare.com"), "https://abc-123.trycloudflare.com");
  assert.equal(tunnelUrl("Forwarding https://demo.lhr.life"), "https://demo.lhr.life");
  assert.equal(tunnelUrl("aucun tunnel"), null);
});

test("API Desktop protégée, création, mise à jour et fermeture d'une session", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "berkios-tauri-emulator-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "assets"), { recursive: true });
  fs.writeFileSync(path.join(root, "index.html"), '<!doctype html><html><head></head><body><script type="module" src="/assets/mobile-runtime-test.js"></script></body></html>');
  fs.writeFileSync(path.join(root, "assets", "mobile-runtime-test.js"), "// test runtime");
  const token = "a".repeat(64);
  const emulator = startDesktopEmulator({ studioDir: root, mobileRuntimePath: path.join(root, "assets", "mobile-runtime-test.js"), apiToken: token });
  t.after(() => emulator.stop());
  const port = await emulator.start();
  const base = `http://127.0.0.1:${port}`;
  const headers = { "Content-Type": "application/json", "X-Berkios-Emulator-Token": token };

  const denied = await fetch(`${base}/__berkios/emulator/session`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project: { name: "Demo" }, mode: "local" }) });
  assert.equal(denied.status, 401);

  const health = await fetch(`${base}/__berkios/emulator/health`, { headers });
  assert.equal(health.status, 200);

  const created = await fetch(`${base}/__berkios/emulator/session`, { method: "POST", headers, body: JSON.stringify({ project: { name: "Demo" }, mode: "local" }) });
  assert.equal(created.status, 201);
  const session = await created.json();
  assert.match(session.token, /^[A-Za-z0-9_-]{32}$/);
  assert.match(session.localUrl, /^http:\/\//);

  const update = await fetch(`${base}/__berkios/emulator/session/${session.token}/update`, { method: "POST", headers, body: JSON.stringify({ project: { name: "Demo 2" } }) });
  assert.equal(update.status, 200);
  assert.equal((await update.json()).version, 2);

  const read = await fetch(`${base}/__berkios/emulator/session/${session.token}`, { headers });
  assert.equal(read.status, 200);
  assert.equal((await read.json()).project.name, "Demo 2");

  // Le téléphone reçoit une page HTML avec son runtime versionné et un cookie de session.
  const local = new URL(session.localUrl);
  const mobileBase = `http://127.0.0.1:${local.port}`;
  const mobilePage = await fetch(`${mobileBase}/__berkios/mobile/${session.token}`);
  assert.equal(mobilePage.status, 200);
  const html = await mobilePage.text();
  assert.ok(html.includes(`mobile-runtime-test.js?session=${session.token}`));
  assert.match(mobilePage.headers.get("set-cookie") || "", /bk_emu=/);
  const mobileAsset = await fetch(`${mobileBase}/assets/mobile-runtime-test.js?session=${session.token}`, {
    headers: { Cookie: (mobilePage.headers.get("set-cookie") || "").split(";")[0] },
  });
  assert.equal(mobileAsset.status, 200);
  assert.match(await mobileAsset.text(), /test runtime/);

  const removed = await fetch(`${base}/__berkios/emulator/session/${session.token}`, { method: "DELETE", headers });
  assert.equal(removed.status, 200);
});
