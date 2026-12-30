// Accueil : carte « Application client-serveur » (v0.7.294).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEmptyProject, parseProject } from "../src/model/project.ts";

const welcome = readFileSync(new URL("../src/welcome.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("l'accueil propose la carte « Application client-serveur » et la route vers le démarrage", () => {
  assert.match(welcome, /export type StartMode = "excel" \| "standalone" \| "client-server" \| "website";/);
  assert.match(welcome, /data-start="client-server"[\s\S]{0,400}Application client-serveur/);
  assert.match(welcome, /start === "client-server"\) \{ hooks\.start\(start\)/);
  assert.match(main, /const projectMode: ProjectMode = mode === "excel" \? "excel" : "standalone"/);
  assert.match(main, /if \(mode === "client-server"\) fresh\.architecture = "client-serveur";/);
});

test("un projet client-serveur garde son architecture à l'enregistrement et à la relecture", () => {
  const p = createEmptyProject("standalone");
  p.architecture = "client-serveur";
  const back = parseProject(JSON.parse(JSON.stringify(p)));
  assert.equal(back.ok, true, JSON.stringify((back as { errors?: unknown }).errors));
  assert.equal(back.project?.architecture, "client-serveur");
  const plain = parseProject(JSON.parse(JSON.stringify(createEmptyProject("standalone"))));
  assert.equal(plain.project?.architecture, undefined);
  const forged = createEmptyProject("standalone") as unknown as Record<string, unknown>;
  forged.architecture = "autre";
  assert.equal(parseProject(JSON.parse(JSON.stringify(forged))).project?.architecture, undefined, "valeur inconnue ignorée");
});
