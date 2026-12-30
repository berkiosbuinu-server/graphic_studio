import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("groupe 1 : les entrées sont des conteneurs de requêtes (réaction à la largeur du cadre)", () => {
  assert.match(css, /\.t-input[^{]*\{\s*container-type:\s*inline-size;\s*container-name:\s*wf(?: wc)?;/);
  assert.match(css, /@container wf \(max-width: 260px\)/);
  assert.match(css, /@container wf \(min-width: 420px\)/);
});

test("groupe 1 : seuls les panneaux « zone multiligne » deviennent conteneurs (pas les panneaux conteneurs)", () => {
  assert.doesNotMatch(css, /\.t-input,\s*\.t-panel\s*\{\s*container-type/);
  assert.match(css, /\.t-panel:has\(\.w-textarea-body\)/);
});

test("groupe 1 : la zone multiligne n'est plus redimensionnable à la main et remplit son cadre", () => {
  assert.doesNotMatch(main, /resize:both/);
  assert.match(css, /\.w-textarea\s*\{[^}]*resize:\s*none/);
});

test("groupe 1 : cibles tactiles ≥ 40 px", () => {
  assert.match(css, /@media \(pointer: coarse\)\s*\{[^}]*min-height:\s*40px/);
});
