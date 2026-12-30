import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { crc32, createZip } from "../src/model/zip.ts";
import { addAppModule, ensureApplication } from "../src/model/app-modules.ts";
import { splitProject } from "../src/model/project-folder.ts";
import { createStarterProject } from "../src/model/project.ts";

test("crc32 connu", () => { assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926); });

test("chemins dangereux refusés", () => {
  assert.throws(() => createZip({ "../x": "a" }), /refusé/);
  assert.throws(() => createZip({ "/x": "a" }), /refusé/);
});

test("l'archive du dossier de projet est lisible par unzip (si disponible) et contient les modules", () => {
  const p = createStarterProject("standalone") as any;
  addAppModule(p, "Chemins"); ensureApplication(p);
  const files = splitProject(p);
  assert.ok(files["modules/chemins.bk"] && files["CetteApplication.bk"]);
  const dir = mkdtempSync(join(tmpdir(), "zip-"));
  const zip = join(dir, "p.zip"); writeFileSync(zip, createZip(files));
  let listing = ""; try { listing = execFileSync("unzip", ["-l", zip], { encoding: "utf8" }); } catch { return; }
  assert.match(listing, /modules\/chemins\.bk/); assert.match(listing, /CetteApplication\.bk/);
  execFileSync("unzip", ["-tq", zip]);
  assert.equal(readFileSync(zip).subarray(0, 2).toString(), "PK");
});

import { readZip } from "../src/model/zip.ts";
import { assembleProject } from "../src/model/project-folder.ts";
import { serializeProject } from "../src/model/project.ts";

test("aller-retour : projet → zip → projet identique (modules et CetteApplication compris)", async () => {
  const p = createStarterProject("standalone") as any;
  addAppModule(p, "Chemins"); addAppModule(p, "Sync"); ensureApplication(p);
  const back = assembleProject(await readZip(createZip(splitProject(p))));
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
});

test("readZip lit une archive deflate produite par zip", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zipr-")); writeFileSync(join(dir, "a.txt"), "bonjour ".repeat(200));
  const out = join(dir, "x.zip");
  try { execFileSync("zip", ["-qj", out, join(dir, "a.txt")]); } catch { return; }
  assert.equal((await readZip(new Uint8Array(readFileSync(out))))["a.txt"], "bonjour ".repeat(200));
});

test("readZip refuse le contenu invalide, corrompu ou dangereux", async () => {
  await assert.rejects(() => readZip(new Uint8Array(40)), /pas une archive/);
  const good = createZip({ "a.txt": "abc" });
  const bad = new Uint8Array(good); bad[35] = 0x62; // contenu modifié → CRC faux
  await assert.rejects(() => readZip(bad), /contrôle/);
  const evil = createZip({ "ok.txt": "x" }); const text = new TextDecoder("latin1").decode(evil).replaceAll("ok.txt", "../.tx");
  await assert.rejects(() => readZip(Uint8Array.from(text, (c) => c.charCodeAt(0))), /refusé/);
});
