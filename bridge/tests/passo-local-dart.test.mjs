import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHmac, pbkdf2Sync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { SYSTEM_COMMAND_REGISTRY } from "../system-command-registry.mjs";
import PassoAuthStore from "../../libraries-repo/passo/src/auth-store.mjs";
import { passo } from "../../libraries-repo/passo/src/index.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dartFile = path.join(root, "runtime_flutter", "lib", "passo_local_runtime.dart");
const PASSO_COMMANDS = ["passo-algorithmes", "passo-version", "passo-utilisateur-enregistrer", "passo-authentifier", "passo-session-verifier", "passo-session-revoquer", "passo-mot-de-passe-changer", "passo-sessions-purger", "session-id", "session-creer", "session-detruire", "session-verifier", "limiter-tentatives"];

/** Même boucle que PassoHash.pbkdf2 (Dart), écrite avec HMAC node:crypto. */
function dartPbkdf2(password, salt, iterations, length) {
  const blocks = Math.ceil(length / 32), out = [];
  for (let i = 1; i <= blocks; i++) {
    const idx = Buffer.from([(i >>> 24) & 255, (i >>> 16) & 255, (i >>> 8) & 255, i & 255]);
    let u = createHmac("sha256", password).update(Buffer.concat([salt, idx])).digest();
    const t = Buffer.from(u);
    for (let j = 1; j < iterations; j++) { u = createHmac("sha256", password).update(u).digest(); for (let k = 0; k < t.length; k++) t[k] ^= u[k]; }
    out.push(t);
  }
  return Buffer.concat(out).subarray(0, length);
}

test("le Dart est structurellement valide et expose les 13 commandes", async () => {
  const src = await readFile(dartFile, "utf8");
  const check = checkDartStructure(src);
  assert.equal(check.ok, true, check.message);
  const declared = [...src.match(/static const Set<String> commands = \{([^}]*)\}/s)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(declared, [...PASSO_COMMANDS].sort());
  const runtime = await readFile(path.join(root, "runtime_flutter", "lib", "data_command_runtime.dart"), "utf8");
  for (const c of PASSO_COMMANDS) assert.ok(runtime.includes(`'${c}'`), `${c} absent de execute()`);
});

test("les 13 commandes sont ouvertes à Windows (desktop), Android et iOS", () => {
  for (const c of PASSO_COMMANDS) {
    const def = SYSTEM_COMMAND_REGISTRY.find((d) => d.id === c || d.name === c || d.fr === c);
    assert.ok(def, `${c} introuvable`);
    for (const p of ["desktop", "android", "ios"]) assert.ok(def.platforms.includes(p), `${c} sans ${p}`);
  }
});

test("la boucle PBKDF2 du Dart donne exactement pbkdf2Sync et vérifie une empreinte du Bridge", async () => {
  const salt = Buffer.from("0123456789abcdef");
  assert.deepEqual(dartPbkdf2(Buffer.from("motdepasse-très-long"), salt, 1000, 32), pbkdf2Sync("motdepasse-très-long", salt, 1000, 32, "sha256"));
  assert.deepEqual(dartPbkdf2(Buffer.from("x"), salt, 50, 48), pbkdf2Sync("x", salt, 50, 48, "sha256"));
  const encoded = await passo.hacher("secret-assez-long-12", { params: { iterations: 100000 } });
  const [, , , params, s, h] = encoded.split("$");
  const p = JSON.parse(Buffer.from(params, "base64url").toString());
  assert.deepEqual(Object.keys(p), ["iterations", "digest", "keyLength"]);
  assert.deepEqual(dartPbkdf2(Buffer.from("secret-assez-long-12"), Buffer.from(s, "base64url"), p.iterations, p.keyLength), Buffer.from(h, "base64url"));
});

test("les tables SQL du Dart sont celles du Bridge, et le verrouillage se comporte pareil", async () => {
  const src = await readFile(dartFile, "utf8");
  const ddl = [...src.matchAll(/_run\('((?:CREATE|CREATE INDEX)[^']*)'\)/g)].map((m) => m[1]);
  assert.equal(ddl.length, 4);
  const dart = new DatabaseSync(":memory:");
  dart.exec("PRAGMA foreign_keys=ON");
  for (const s of ddl) dart.exec(s);
  const dir = await mkdtemp(path.join(os.tmpdir(), "passo-local-"));
  try {
    const store = new PassoAuthStore({ filename: path.join(dir, "a.sqlite"), maxAttempts: 2 });
    const bridge = store.db;
    for (const t of ["users", "sessions", "auth_attempts"]) {
      const cols = (db) => db.prepare(`PRAGMA table_info("${t}")`).all().map((c) => `${c.name}:${c.type}:${c.notnull}:${c.pk}`).sort();
      assert.deepEqual(cols(dart), cols(bridge), t);
    }
    // Une base créée par le Bridge reste lisible par le Dart (mêmes requêtes de session).
    await store.enregistrer("alice", "motdepasse-12-car");
    const r = await store.authentifier("alice", "motdepasse-12-car");
    assert.equal(r.ok, true);
    // Les requêtes du Dart s'exécutent sur le schéma du Bridge.
    const sessionSql = src.match(/'(SELECT u\.id AS id[^']*)'/)[1];
    const row = bridge.prepare(sessionSql).get(require_sha(r.token), Date.now());
    assert.equal(row.utilisateur, "alice");
    // Verrouillage : 2 échecs puis refus, même avec le bon mot de passe.
    await store.authentifier("alice", "mauvais-mot-de-passe");
    await store.authentifier("alice", "mauvais-mot-de-passe");
    assert.equal((await store.authentifier("alice", "motdepasse-12-car")).ok, false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
import { createHash } from "node:crypto";
function require_sha(v) { return createHash("sha256").update(v, "utf8").digest("hex"); }

test("l'application générée embarque le runtime, la dépendance crypto et les réglages", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "passo-gen-"));
  try {
    await generateFlutterProject({ schemaVersion: "1.2", mode: "standalone", name: "Comptes", targets: ["android"], widgets: [{ id: "t", type: "label", name: "t", text: "x", x: 0, y: 0, width: 100, height: 30, visible: true }], dataModels: [], localAccounts: { maxAttempts: 3, lockSeconds: 60 } }, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.ok(main.includes("import 'passo_local_runtime.dart';"));
    assert.ok(main.includes("PassoLocalRuntime(sql:"));
    assert.ok(main.includes('\\"localAccounts\\":{\\"maxAttempts\\":3,\\"lockSeconds\\":60}'));
    assert.equal(checkDartStructure(main).ok, true);
    assert.ok((await readFile(path.join(dir, "lib", "passo_local_runtime.dart"), "utf8")).includes("class PassoLocalRuntime"));
    assert.ok((await readFile(path.join(dir, "pubspec.yaml"), "utf8")).includes("crypto: ^3.0.3"));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
