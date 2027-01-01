import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPairSync, createPublicKey, verify as verifySignature, createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3400 + Math.floor(Math.random() * 400);
const TOKEN = "t".repeat(48);
let child; let root; let envelope; let out;
const H = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };
const post = async (route, body, headers = H) => { const r = await fetch(`http://127.0.0.1:${PORT}${route}`, { method: "POST", headers, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "bk-srv-"));
  const nativeHost = path.join(root, "berkios-host.exe");
  await writeFile(nativeHost, "MZ-rust-host");
  const player = path.join(root, "player"); await mkdir(player); await writeFile(path.join(player, "index.html"), "<html><head></head><body></body></html>");
  out = path.join(root, "sorties"); await mkdir(out);
  const keys = generateKeyPairSync("ed25519");
  const privateKeyFile = path.join(root, "package-signing-private.pem");
  const publicKeyFile = path.join(root, "package-signing-public.pem");
  await writeFile(privateKeyFile, keys.privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  await writeFile(publicKeyFile, keys.publicKey.export({ type: "spki", format: "pem" }));
  envelope = JSON.parse(await readFile(path.join(here, "..", "..", "examples", "visuel", "1.3", "gestion-stock.berkios"), "utf8"));
  child = spawn(process.execPath, [path.join(here, "..", "server.mjs")], { env: { ...process.env, BERKIOS_BRIDGE_PORT: String(PORT), BERKIOS_BRIDGE_TOKEN: TOKEN, BERKIOS_PACKAGE_PUBLISH_TOKEN: "publish-" + TOKEN, BERKIOS_PACKAGE_SIGNING_PRIVATE_KEY_FILE: privateKeyFile, BERKIOS_PACKAGE_SIGNING_PUBLIC_KEY_FILE: publicKeyFile, BERKIOS_PUBLISHED_PACKAGES_DIR: path.join(root, "published-packages"), BERKIOS_PACKAGE_INSTALL_DIR: path.join(root, "installed-packages"), BERKIOS_NATIVE_HOST: nativeHost, BERKIOS_PLAYER_DIST: player, BERKIOS_BKSP_PATH: path.join(root, "absent.exe"), BERKIOS_OUTPUT_DIR: path.join(root, "defaut") }, stdio: "ignore" });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) return; } catch { /* attente */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error("Bridge non démarré");
});
after(() => { child?.kill(); });

test("/health annonce les moteurs natif Rust, Flutter et Site", async () => {
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  assert.equal(h.version, JSON.parse(await readFile(path.join(here, "..", "package.json"), "utf8")).version); assert.ok(h.capabilities.includes("native-folder-picker"));
  assert.deepEqual(h.engines.native.targets, ["windows"]); assert.deepEqual(h.engines.flutter.targets, ["windows", "linux", "macos", "android-apk", "android-aab", "web"]);
  assert.equal(h.engines.native.host, "ready"); assert.equal(h.engines.native.player, "ready");
  assert.equal(h.engines.berkios, undefined);
});

test("CORS : autorise uniquement les origines de prévisualisation Tauri en loopback avec port", async () => {
  const local = await fetch(`http://127.0.0.1:${PORT}/health`, { headers: { Origin: "http://127.0.0.1:43121" } });
  assert.equal(local.status, 200);
  assert.equal(local.headers.get("access-control-allow-origin"), "http://127.0.0.1:43121");
  const remote = await fetch(`http://127.0.0.1:${PORT}/health`, { headers: { Origin: "https://example.com" } });
  assert.equal(remote.status, 403);
});
test("registre commun : retourne les manifestes locaux et refuse les résolutions vides", async () => {
  const registry = await post("/api/packages/registry", {});
  assert.equal(registry.status, 200, JSON.stringify(registry.body));
  assert.equal(registry.body.format, "berkios-package-registry/1");
  assert.ok(Array.isArray(registry.body.packages));
  const empty = await post("/api/packages/resolve", { packages: [] });
  assert.equal(empty.status, 400);
  assert.equal(empty.body.error, "packages_required");
});
test("nouvelles routes : jeton obligatoire", async () => {
  for (const route of ["/api/compile", "/api/packages/registry", "/api/packages/resolve", "/api/packages/publish", "/api/packages/download", "/api/packages/install", "/api/pick-folder", "/api/validate-output", "/api/open-folder"]) assert.equal((await post(route, {}, { "Content-Type": "application/json" })).status, 401);
});
test("validate-output : refuse un chemin relatif, crée un dossier absent sur demande", async () => {
  assert.equal((await post("/api/validate-output", { path: "rel/x" })).status, 400);
  assert.equal((await post("/api/validate-output", { path: path.join(out, "neuf") })).status, 400);
  const ok = await post("/api/validate-output", { path: path.join(out, "neuf"), create: true }); assert.equal(ok.status, 200); assert.equal(ok.body.ok, true);
});
test("open-folder : refuse un dossier inconnu de la session", async () => {
  assert.equal((await post("/api/open-folder", { path: "/etc" })).status, 403);
});
test("generate engine=native : EXE Rust assemblé dans le dossier choisi, deux builds = deux dossiers", async () => {
  const req = { package: envelope, buildTarget: "windows", engine: "native", outputDir: out };
  const a = await post("/api/generate", req); assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(a.body.engine, "native"); assert.ok(a.body.outputDirectory.startsWith(out));
  assert.ok((await stat(a.body.exePath)).isFile()); assert.equal(a.body.installer.status, "skipped");
  const b = await post("/api/generate", req); assert.notEqual(a.body.outputDirectory, b.body.outputDirectory);
});
test("generate : moteur inconnu, dossier invalide, cible Android avec moteur Rust", async () => {
  assert.equal((await post("/api/generate", { package: envelope, buildTarget: "windows", engine: "magie" })).body.error, "unknown_engine");
  assert.equal((await post("/api/generate", { package: envelope, buildTarget: "windows", engine: "native", outputDir: "relatif" })).body.error, "output_dir_not_absolute");
  assert.equal((await post("/api/generate", { package: envelope, engine: "native", outputDir: out })).body.error, "build_target_required");
  const android = await post("/api/generate", { package: envelope, buildTarget: "android-apk", engine: "native", outputDir: out });
  assert.ok(["engine_target_not_supported", "build_target_not_in_project"].includes(android.body.error), JSON.stringify(android.body));
});

test("compile : compile réellement un fichier .bk via le compilateur", async () => {
  const source = await readFile(path.join(here, "..", "..", "compiler", "examples", "stock.fr.bk"), "utf8");
  const result = await post("/api/compile", { mode: "bk", language: "fr", fileName: "stock.fr.bk", source });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.ok, true);
  assert.ok(result.body.project, "le compilateur doit renvoyer le projet JSON");
  assert.ok(Array.isArray(result.body.diagnostics));
});
test("compile : refuse un fichier .bk invalide avec diagnostics", async () => {
  const result = await post("/api/compile", { mode: "bk", language: "fr", source: "application \"Test\"\n  type inconnu" });
  assert.equal(result.status, 422);
  assert.equal(result.body.ok, false);
  assert.ok(result.body.diagnostics.length > 0);
});
test("compile : vérifie la syntaxe et les types BERKIOS Core", async () => {
  const source = await readFile(path.join(here, "..", "..", "compiler", "examples", "core", "multilingual", "complet-fr.bks"), "utf8");
  const result = await post("/api/compile", { mode: "core", language: "fr", source });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.ok, true);
  assert.ok(result.body.summary.types >= 1);
});


test("publication de paquet : authentification, manifeste validé, téléchargement et intégrité", async () => {
  const manifest = { format: "berkios-package/1", id: "demo.extension", version: "1.0.0", kind: "component", title: "Extension de démonstration", targets: ["web"], dependencies: {}, components: [{ id: "demo.widget", title: "Widget démo", properties: [], events: [] }] };
  const payload = { manifest, files: [{ path: "web/adapter.dart", content: "// adapter demo\nclass DemoAdapter {}" }] };
  const denied = await post("/api/packages/publish", { ...payload, publishToken: "wrong" });
  assert.equal(denied.status, 403, JSON.stringify(denied.body));
  const published = await post("/api/packages/publish", { ...payload, publishToken: "publish-" + TOKEN });
  assert.equal(published.status, 201, JSON.stringify(published.body));
  assert.equal(published.body.published, true);
  const registry = await post("/api/packages/registry", {});
  assert.ok(registry.body.packages.some(x => x.id === "demo.extension"));
  const downloaded = await post("/api/packages/download", { id: "demo.extension" });
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.body.files[0].path, "web/adapter.dart");
  assert.equal(downloaded.body.signature.algorithm, "Ed25519");
  const signedPayload = Buffer.from(downloaded.body.signature.payloadBase64, "base64url");
  assert.equal(verifySignature(null, signedPayload, createPublicKey(await readFile(path.join(root, "package-signing-public.pem"))), Buffer.from(downloaded.body.signature.signatureBase64, "base64url")), true);
  assert.equal(downloaded.body.signature.publicKeyFingerprint, createHash("sha256").update(createPublicKey(await readFile(path.join(root, "package-signing-public.pem"))).export({ type: "spki", format: "der" })).digest("hex"));
  const downloadFile = path.join(root, "download.json");
  await writeFile(downloadFile, JSON.stringify(downloaded.body));
  const verificationOutput = execFileSync(process.execPath, [path.join(here, "..", "scripts", "verify-published-package.mjs"), downloadFile, path.join(root, "package-signing-public.pem")], { encoding: "utf8" });
  assert.match(verificationOutput, /Signature Ed25519 valide/);
  const duplicate = await post("/api/packages/publish", { ...payload, publishToken: "publish-" + TOKEN });
  assert.equal(duplicate.status, 409);
  const nextVersion = { ...payload, manifest: { ...manifest, version: "1.1.0" }, files: [{ path: "web/adapter.dart", content: "// adapter demo v1.1.0\nclass DemoAdapter {}" }] };
  const publishedNext = await post("/api/packages/publish", { ...nextVersion, publishToken: "publish-" + TOKEN });
  assert.equal(publishedNext.status, 201, JSON.stringify(publishedNext.body));
  const latest = await post("/api/packages/download", { id: "demo.extension" });
  assert.equal(latest.status, 200);
  assert.equal(latest.body.manifest.version, "1.1.0");
  const pinned = await post("/api/packages/download", { id: "demo.extension", version: "1.0.0" });
  assert.equal(pinned.status, 200);
  assert.equal(pinned.body.manifest.version, "1.0.0");
  const installed = await post("/api/packages/install", { id: "demo.extension", version: "1.0.0" });
  assert.equal(installed.status, 201, JSON.stringify(installed.body));
  assert.equal(installed.body.signatureVerified, true);
  assert.equal(await readFile(path.join(root, "installed-packages", "demo.extension", "web", "adapter.dart"), "utf8"), "// adapter demo\nclass DemoAdapter {}");
  assert.equal((await post("/api/packages/install", { id: "demo.extension", version: "1.0.0" })).status, 409);
  const latestRegistry = await post("/api/packages/registry", {});
  assert.equal(latestRegistry.body.packages.find(x => x.id === "demo.extension").version, "1.1.0");
});

test("publication Store : routes ouvertes, limitées aux dossiers choisis pendant la session", async () => {
  const headers = { "content-type": "application/json", authorization: "Bearer " + TOKEN };
  for (const route of ["/api/store/inspect", "/api/store/publish"]) {
    const response = await fetch(`http://127.0.0.1:${PORT}${route}`, { method: "POST", headers, body: JSON.stringify({ folder: path.join(tmpdir(), "inconnu") }) });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "folder_not_known");
  }
});
