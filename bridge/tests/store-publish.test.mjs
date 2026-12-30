import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { findRelease, publishToStore, storeBase } from "../store-publish.mjs";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const listing = { title: "Démo", description: "Essai", category: "Other", tags: ["a"] };

function bksp(version) {
  const manifest = Buffer.from(JSON.stringify({ app_id: "com.berkios.demo", name: "Demo", version, publisher: "BERKIOS" }));
  const head = Buffer.alloc(52); head.write("BKSP"); head.writeUInt32LE(manifest.length, 8);
  return Buffer.concat([head, manifest]);
}
async function project(...versions) {
  const root = await mkdtemp(path.join(os.tmpdir(), "bkstore-"));
  const dir = path.join(root, "installer"); await mkdir(dir);
  for (const v of versions) { await writeFile(path.join(dir, `Demo_${v}.bksp`), bksp(v)); await writeFile(path.join(dir, `Demo_Setup_${v}.exe`), `MZ ${v}`); }
  return root;
}
async function store(handler) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("latin1");
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
    const [status, data, headers] = handler(req);
    res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(data));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((r) => server.close(r)) };
}

test("choisit la version la plus haute qui a son Setup.exe", async () => {
  const root = await project("1.2.0", "1.10.0");
  await writeFile(path.join(root, "installer", "Demo_2.0.0.bksp"), bksp("2.0.0"));
  assert.equal((await findRelease(root)).version, "1.10.0");
  await assert.rejects(findRelease(path.join(root, "absent")), { code: "store_release_not_found" });
  await rm(root, { recursive: true, force: true });
});

test("HTTPS exigé hors du poste local", () => {
  assert.equal(storeBase("https://store.exemple.com/store/"), "https://store.exemple.com");
  assert.equal(storeBase("http://127.0.0.1:8080"), "http://127.0.0.1:8080");
  assert.throws(() => storeBase("http://store.exemple.com"), { code: "store_url_insecure" });
  assert.throws(() => storeBase("https://a:b@exemple.com"), { code: "store_url_invalid" });
});

test("envoie paquet, Setup.exe puis fiche avec l'identifiant du paquet", async () => {
  const root = await project("1.0.0");
  const s = await store((req) => [201, req.url === "/v1/packages" ? { published: true } : { status: "pending_review" }]);
  const result = await publishToStore({ folder: root, url: s.url, apiKey: "cle", listing, env: {} });
  assert.equal(result.status, "pending_review");
  assert.equal(result.storeUrl, `${s.url}/store`);
  assert.deepEqual(s.seen.map((r) => r.url), ["/v1/packages", "/v1/store/submissions"]);
  assert.ok(s.seen.every((r) => r.auth === "Bearer cle"));
  assert.match(s.seen[0].body, /filename="Demo_Setup_1\.0\.0\.exe"/);
  assert.equal(JSON.parse(s.seen[1].body).app_id, "com.berkios.demo");
  await s.close(); await rm(root, { recursive: true, force: true });
});

test("version déjà envoyée : reprise si identique, refus si différente", async () => {
  const root = await project("1.0.0");
  let digest = hash(bksp("1.0.0"));
  const s = await store((req) => {
    if (req.url === "/v1/packages") return [409, { detail: "exists" }];
    if (req.method === "GET") return [200, { sha256: digest, setup_sha256: hash("MZ 1.0.0") }];
    return [201, { status: "approved" }];
  });
  const options = { folder: root, url: s.url, apiKey: "cle", listing, env: {} };
  assert.equal((await publishToStore(options)).status, "approved");
  digest = "autre";
  await assert.rejects(publishToStore(options), { code: "store_version_exists" });
  await s.close(); await rm(root, { recursive: true, force: true });
});

test("la clé n'est ni redirigée ni envoyée à un autre Store que celui de l'environnement", async () => {
  const root = await project("1.0.0");
  const other = await store(() => [201, {}]);
  const s = await store(() => [307, {}, { location: `${other.url}/v1/packages` }]);
  await assert.rejects(publishToStore({ folder: root, url: s.url, apiKey: "cle", listing, env: {} }), { code: "store_unreachable" });
  await assert.rejects(publishToStore({ folder: root, url: other.url, listing, env: { BERKIOS_STORE_URL: s.url, BERKIOS_STORE_API_KEY: "secret" } }), { code: "store_key_missing" });
  assert.equal(other.seen.length, 0);
  await s.close(); await other.close(); await rm(root, { recursive: true, force: true });
});
