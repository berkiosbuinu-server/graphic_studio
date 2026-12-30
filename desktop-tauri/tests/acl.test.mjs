import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../src-tauri/${path}`, import.meta.url), "utf8");
const commands = read("src/main.rs").match(/generate_handler!\[([\s\S]*?)\]/)[1].split(",").map((c) => c.trim()).filter(Boolean);
const permission = (command) => `allow-${command.replaceAll("_", "-")}`;
const capability = (name) => JSON.parse(read(`capabilities/${name}.json`));

test("chaque commande est déclarée dans build.rs et autorisée au Studio", () => {
  const build = read("build.rs");
  const studio = capability("default").permissions;
  for (const command of commands) {
    assert.ok(build.includes(`"${command}"`), `${command} absent de build.rs`);
    assert.ok(studio.includes(permission(command)), `${command} absent de default.json`);
  }
});

test("la fenêtre Application accède aux données, pas au disque de travail", () => {
  const app = capability("application");
  assert.deepEqual(app.windows, ["application"]);
  assert.deepEqual(app.remote.urls, ["http://127.0.0.1:*/*"]);
  for (const command of ["sqlite_save_form", "sqlite_load_form", "data_create", "data_list", "data_update", "data_delete"]) {
    assert.ok(app.permissions.includes(permission(command)), command);
  }
  assert.ok(!app.permissions.some((p) => p.startsWith("allow-workspace-")));
});
