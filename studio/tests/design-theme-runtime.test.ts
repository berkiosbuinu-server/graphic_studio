import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("le thème du projet est appliqué à la scène Web et aux couleurs par défaut des composants", async () => {
  const main = await readFile(path.join(root, "src", "main.ts"), "utf8");
  assert.match(main, /function activeDesignPalette\(\)/);
  assert.match(main, /function themedWidgetStyle\(w: BerkiosWidget\)/);
  assert.match(main, /style\.background = palette\.primary/);
  assert.match(main, /style\.background = palette\.surface/);
  assert.match(main, /canvas\.style\.backgroundColor = .*palette\.surface/);
  assert.match(main, /const s = mode === "preview" \? themedWidgetStyle\(w\) : w\.style/);
});
