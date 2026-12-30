// BERKIOS Editor dans l'application de bureau : contrôles statiques de cohérence.
// Le code Rust n'est pas compilé par ces tests (cargo requis) : ils garantissent que les maillons restent alignés entre eux
// (commande déclarée, capacité de fenêtre, shim, copie de l'éditeur dans le paquet, ressources requises du Bridge).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RESOURCE_CHECKS } from "../scripts/lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(path.join(here, "..", ...p), "utf8");
const main = read("src-tauri", "src", "main.rs");

test("main.rs : open_editor et editor_dirty_reply sont des commandes déclarées ET enregistrées", () => {
  for (const cmd of ["open_editor", "editor_dirty_reply"]) {
    assert.match(main, new RegExp(`#\\[tauri::command\\]\\s*async fn ${cmd}\\b`), `${cmd} déclarée`);
    const handler = /generate_handler!\[([\s\S]*?)\]\)/.exec(main)?.[1] ?? "";
    assert.match(handler, new RegExp(`\\b${cmd}\\b`), `${cmd} enregistrée dans generate_handler!`);
  }
});

test("main.rs : la fenêtre de l'éditeur pointe vers la page embarquée et partage le pont du Bridge", () => {
  assert.match(main, /const EDITOR_LABEL: &str = "editor";/);
  assert.match(main, /WebviewUrl::App\("editor\/index\.html"\.into\(\)\)/);
  assert.match(main, /fn shim_script\(/);
  const shimCalls = main.match(/shim_script\(/g) ?? [];
  assert.ok(shimCalls.length >= 3, "défini une fois, utilisé par la fenêtre principale ET celle de l'éditeur");
  assert.match(main, /editor_force_close: AtomicBool::new\(false\)/);
  assert.match(main, /editor_close_pending: AtomicBool::new\(false\)/);
  assert.match(main, /__berkiosEditorQueryDirty/);
});

test("capacités : la fenêtre « editor » reçoit les mêmes permissions que « main »", () => {
  const cap = JSON.parse(read("src-tauri", "capabilities", "default.json"));
  assert.ok(cap.windows.includes("main") && cap.windows.includes("editor"));
});

test("shim : openEditor appelle open_editor, et la confirmation de fermeture appelle editor_dirty_reply", () => {
  const shim = read("src-tauri", "src", "shim.js");
  assert.match(shim, /openEditor: function \(\) \{ return result\("open_editor"\); \}/);
  assert.match(shim, /call\("editor_dirty_reply", \{ dirty: dirty \}\)/);
  assert.match(shim, /window\.__berkiosEditorQueryDirty = function/);
});

test("prepare.mjs : l'éditeur est construit et copié dans dist-studio/editor ; l'éditeur source existe", () => {
  const prepare = read("scripts", "prepare.mjs");
  assert.match(prepare, /path\.join\(editorRoot, "scripts", "build\.mjs"\)/);
  assert.match(prepare, /path\.join\(out, "editor"\)/);
  for (const f of ["index.html", "scripts/build.mjs", "src/app.js", "styles/editor.css"]) assert.ok(existsSync(path.join(here, "..", "..", "editor", f)), `editor/${f}`);
});

test("ressources requises : le Bridge embarque editor-routes.mjs et le CLI du compilateur", () => {
  const paths = RESOURCE_CHECKS.filter((c) => c.required).map((c) => c.path);
  assert.ok(paths.includes("bridge/editor-routes.mjs"));
  assert.ok(paths.includes("compiler/bin/berkios.mjs"));
  assert.ok(existsSync(path.join(here, "..", "..", "bridge", "editor-routes.mjs")));
  assert.match(readFileSync(path.join(here, "..", "..", "bridge", "server.mjs"), "utf8"), /from "\.\/editor-routes\.mjs"/);
});

test("CSP : le Worker d'exécution et les modules de l'éditeur restent couverts par script-src 'self'", () => {
  const conf = JSON.parse(read("src-tauri", "tauri.conf.json"));
  const csp = String(conf.app?.security?.csp ?? "");
  assert.match(csp, /script-src[^;]*'self'/);
  assert.doesNotMatch(csp, /worker-src/, "pas de worker-src dédié : worker-src retombe sur script-src 'self' (Worker chargé depuis un fichier, pas un blob)");
  assert.match(csp, /connect-src[^;]*http:\/\/127\.0\.0\.1:\*/);
});

test("main.rs : la fenêtre Application est créée par Tauri et reçoit le pont local", () => {
  const source = read("src-tauri", "src", "main.rs");
  const shim = read("src-tauri", "src", "shim.js");
  const capabilities = JSON.parse(read("src-tauri", "capabilities", "application.json"));
  assert.match(source, /async fn open_application_window/);
  assert.match(source, /caller\.label\(\) != "main"/);
  assert.match(source, /WebviewWindowBuilder::new\(&app, "application", WebviewUrl::External\(parsed\)\)/);
  assert.match(source, /open_application_window,/);
  assert.ok(capabilities.windows.includes("application"));
  assert.match(shim, /openApplicationWindow: function/);
});
