// Câblage de la connexion API dans le Studio (sources de données, action de bouton) : contrôles de source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { API_AUTH_MODES, API_PRESETS, sanitizeConnection } from "../src/model/api-connection.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const project = readFileSync(new URL("../src/model/project.ts", import.meta.url), "utf8");

test("le formulaire des sources propose tous les modes d'authentification et protocoles", () => {
  assert.match(main, /API_AUTH_MODES\.map/); assert.match(main, /API_PROTOCOLS\.map/); assert.match(main, /name="preset"/);
  for (const field of ["loginUrl", "loginUserField", "loginPasswordField", "tokenPath", "refreshUrl", "tokenUrl", "clientId", "headerName", "headers"]) assert.ok(main.includes(`name="${field}"`), field);
  assert.equal(API_AUTH_MODES.length, 7);
});

test("les gabarits sont valides et ne contiennent aucun secret", () => {
  for (const [key, p] of Object.entries(API_PRESETS)) {
    const c = sanitizeConnection({ protocol: p.protocol, baseUrl: "https://api.exemple.com", auth: p.auth });
    assert.equal(c.auth.mode, p.auth.mode, key);
    assert.ok(!/secret|password"\s*:\s*"[^"]/i.test(JSON.stringify(p)), key);
  }
});

test("les secrets restent en mémoire : dialogue masqué, jamais dans DataSourceConfig ni dans l'action du bouton", () => {
  assert.match(main, /type: SECRET_LABELS\[n\]\[1\] \? "password"/);
  assert.match(main, /type="\$\{f\.type === "password" \? "password" : "text"\}"/);
  const iface = main.slice(main.indexOf("interface DataSourceConfig"), main.indexOf("const apiSession"));
  assert.ok(!/token|password|secret/i.test(iface.replace(/Secrets et jetons[^\n]*|ne contient jamais de secret/gi, "")), "aucun champ secret dans DataSourceConfig");
  assert.match(project, /apiSourceId/); assert.ok(!/apiToken|apiPassword|apiSecret/.test(project));
});

test("la déconnexion et la suppression d'une source effacent la session", () => {
  assert.match(main, /data-disconnect-source[\s\S]{0,200}apiSession\.clear/);
  assert.match(main, /apiSession\.clear\(b\.dataset\.deleteSource/);
});

test("l'action « Appeler une API REST » peut utiliser une source connectée", () => {
  assert.match(main, /case "buttonAction\.apiSourceId"/); assert.match(main, /callSourceApi\(apiSource, spec\)/);
});
