// Exécute shim.js dans un faux navigateur et vérifie le contrat de window.berkiosDesktop avec les commandes Rust.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Les objets créés dans le contexte vm ont d'autres prototypes : on compare leur forme JSON.
const plain = (v) => JSON.parse(JSON.stringify(v));

const src = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "src", "shim.js"), "utf8");
const cfg = { version: "9.9.9", platform: "win32", bridgeUrl: "http://127.0.0.1:3001", bridgeToken: "tok" };

function boot(handler, extraConfig = {}, nativeFetch) {
  const calls = [];
  const listeners = {};
  const win = {
    __TAURI_INTERNALS__: { invoke: async (cmd, args) => { calls.push([cmd, args]); return handler(cmd, args); } },
    addEventListener: (n, f) => { listeners[n] = f; },
    console,
    URL,
    Headers,
    Request,
    location: { href: "http://tauri.localhost/index.html", origin: "http://tauri.localhost" },
    fetch: nativeFetch || (async () => ({ ok: true })),
  };
  win.window = win;
  win.document = { addEventListener: (n, f) => { listeners["doc:" + n] = f; } };
  vm.runInNewContext(src.replace("__BERKIOS_CONFIG__", JSON.stringify({ ...cfg, ...extraConfig })), win);
  return { win, calls, listeners };
}

test("expose la configuration et refuse l'écrasement", () => {
  const { win } = boot(() => null);
  assert.equal(win.berkiosDesktop.isDesktop, true);
  assert.equal(win.berkiosDesktop.bridgeToken, "tok");
  assert.equal(win.berkiosDesktop.platform, "win32");
  assert.equal(Object.isFrozen(win.berkiosDesktop), true);
});

test("les arguments suivent les noms des commandes Rust", async () => {
  const { win, calls } = boot(() => ({ ok: true }));
  const d = win.berkiosDesktop;
  await d.saveProject("p.berkios", "{}");
  await d.writeDataFile("x", "a,b", "csv");
  await d.saveFormSqlite("k", { a: 1 });
  await d.loadFormSqlite("k");
  await d.dataCreate("m", { a: 1 });
  await d.dataList("m");
  await d.dataUpdate("m", "r", { a: 2 });
  await d.dataDelete("m", "r");
  assert.deepEqual(plain(calls.map((c) => c[0])), ["save_project", "write_data_file", "sqlite_save_form", "sqlite_load_form", "data_create", "data_list", "data_update", "data_delete"]);
  assert.deepEqual(plain(calls[0][1]), { suggestedName: "p.berkios", content: "{}" });
  assert.deepEqual(plain(calls[6][1]), { modelId: "m", recordId: "r", values: { a: 2 } });
});

test("une erreur de transport devient { ok:false } ou null", async () => {
  const { win } = boot(() => { throw new Error("boom"); });
  const r = await win.berkiosDesktop.dataList("m");
  assert.equal(r.ok, false);
  assert.match(r.error, /boom/);
  assert.equal(await win.berkiosDesktop.openProject(), null);
});

test("ouverture de projet et confirmation de fermeture", async () => {
  const { win, calls } = boot(() => null);
  const got = [];
  win.berkiosDesktop.onOpenProject((f) => got.push(f.name));
  win.__berkiosOpen({ name: "a.berkios" });
  assert.deepEqual(plain(got), ["a.berkios"]);
  win.berkiosDesktop.onQueryDirty(() => true);
  win.__berkiosQueryDirty();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(plain(calls.at(-1)), ["dirty_reply", { dirty: true }]);
});

test("Ctrl+O ouvre la boîte native", async () => {
  const { win, listeners } = boot((cmd) => (cmd === "open_project" ? { name: "z.berkios" } : null));
  const got = [];
  win.berkiosDesktop.onOpenProject((f) => got.push(f.name));
  let prevented = false;
  listeners.keydown({ ctrlKey: true, key: "O", preventDefault() { prevented = true; }, stopImmediatePropagation() {} });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(prevented, true);
  assert.deepEqual(plain(got), ["z.berkios"]);
});

test("BERKIOS Editor : ouverture de la fenêtre et confirmation de fermeture dédiées", async () => {
  const { win, calls } = boot(() => null);
  await win.berkiosDesktop.openEditor();
  assert.deepEqual(plain(calls.at(-1)), ["open_editor", {}]);
  win.berkiosDesktop.onEditorQueryDirty(() => false);
  win.berkiosDesktop.onEditorQueryDirty(() => true);
  win.__berkiosEditorQueryDirty();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(plain(calls.at(-1)), ["editor_dirty_reply", { dirty: true }]);
  // la confirmation du Studio reste distincte
  win.__berkiosQueryDirty();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(plain(calls.at(-1)), ["dirty_reply", { dirty: false }]);
});

test("un .zip de projet est remis au Studio via « Ouvrir .zip » (jamais lu comme du texte)", async () => {
  const zip = { name: "Projet.zip", path: "C:\\Projet.zip", content: "", base64: "UEsDBP8=" };
  const { win } = boot((cmd) => (cmd === "open_project" ? zip : null));
  const events = []; let assigned = null;
  const input = { set files(v) { assigned = v; }, dispatchEvent: (e) => { events.push(e.type); return true; } };
  win.document.getElementById = (id) => (id === "file-import-folder" ? input : null);
  win.atob = (s) => Buffer.from(s, "base64").toString("binary");
  win.Uint8Array = Uint8Array; win.Event = class { constructor(t) { this.type = t; } };
  win.File = class { constructor(parts, name) { this.parts = parts; this.name = name; } };
  win.DataTransfer = class { constructor() { this.items = { add: (f) => { this.files = [f]; } }; } };
  const r = await win.berkiosDesktop.openProject();
  assert.equal(r, null);
  assert.equal(assigned[0].name, "Projet.zip");
  assert.deepEqual([...assigned[0].parts[0]], [0x50, 0x4b, 3, 4, 255]);
  assert.deepEqual(events, ["change"]);
});


test("redirige uniquement les routes d'émulation vers le service Node local avec son jeton", async () => {
  const requests = [];
  const nativeFetch = async (url, options) => { requests.push([url, options]); return { ok: true }; };
  const { win } = boot(() => null, { emulatorUrl: "http://127.0.0.1:34567", emulatorToken: "secret-emulator-token" }, nativeFetch);
  await win.fetch("/__berkios/emulator/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], "http://127.0.0.1:34567/__berkios/emulator/session");
  assert.equal(requests[0][1].headers.get("X-Berkios-Emulator-Token"), "secret-emulator-token");
  await win.fetch("https://example.com/ordinary", {});
  assert.equal(requests.length, 2);
  assert.equal(requests[1][0], "https://example.com/ordinary");
});

test("mode Application : le pont demande une fenêtre native Tauri avec URL locale et dimensions", async () => {
  const { win, calls } = boot(() => ({ ok: true }));
  const result = await win.berkiosDesktop.openApplicationWindow("http://127.0.0.1:45678/", "Ma Boutique", 900, 600);
  assert.equal(result.ok, true);
  assert.deepEqual(plain(calls[0]), ["open_application_window", {
    url: "http://127.0.0.1:45678/", title: "Ma Boutique", width: 900, height: 600
  }]);
});
