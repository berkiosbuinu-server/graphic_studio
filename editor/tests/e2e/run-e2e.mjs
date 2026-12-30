// Tests de bout en bout de BERKIOS Editor dans un vrai navigateur (Chromium via Playwright pour Python).
// Prérequis (hors dépendances du projet) : Python 3 + `pip install playwright` + `playwright install chromium`.
// Usage : node tests/e2e/run-e2e.mjs [--no-bridge]
//   1. construit l'éditeur (dist/) et le sert sur un port local ;
//   2. lance les scénarios « navigateur seul » (projets mémorisés dans le navigateur, émulation, débogage…) ;
//   3. démarre un vrai Bridge (jeton aléatoire, dossier temporaire) et lance le scénario « disque + exécution réelle ».
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildAll } from "../../scripts/build.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..", "..");
const withBridge = !process.argv.includes("--no-bridge");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json" };

const { distRoot } = buildAll();
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.join(distRoot, p === "/" ? "index.html" : p);
  if (!file.startsWith(distRoot)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(file)); }
  catch { res.writeHead(404).end("not found"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const editorUrl = `http://127.0.0.1:${server.address().port}/index.html`;
const work = mkdtempSync(path.join(os.tmpdir(), "bk-e2e-"));
let failed = 0;
const python = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
// Asynchrone : le serveur HTTP ci-dessus tourne dans ce même processus et doit pouvoir répondre pendant le scénario.
const run = (file, env = {}) => new Promise((resolve) => {
  console.log(`\n▶ ${file}`);
  const child = spawn(python, [path.join(here, file)], { stdio: "inherit", env: { ...process.env, EDITOR_URL: editorUrl, ...env } });
  const timer = setTimeout(() => child.kill(), 180_000);
  child.on("close", (code) => { clearTimeout(timer); if (code !== 0) { failed++; console.error(`✗ ${file} (code ${code})`); } resolve(); });
  child.on("error", (e) => { clearTimeout(timer); failed++; console.error(`✗ ${file} : ${e.message} (Python et Playwright sont-ils installés ?)`); resolve(); });
});

for (const f of readdirSync(here).filter((n) => n.endsWith(".py") && !n.startsWith("bridge_"))) await run(f);

if (withBridge) {
  const token = randomBytes(16).toString("hex"), port = 38000 + Math.floor(Math.random() * 1000);
  const origin = new URL(editorUrl).origin;
  const bridge = spawn(process.execPath, [path.join(root, "bridge", "server.mjs")], { cwd: path.join(root, "bridge"), stdio: "ignore", env: { ...process.env, BERKIOS_BRIDGE_PORT: String(port), BERKIOS_BRIDGE_TOKEN: token, BERKIOS_ALLOWED_ORIGINS: origin, BERKIOS_OUTPUT_DIR: path.join(work, "out"), BERKIOS_LIBRARIES_HOME: path.join(work, "libs") } });
  await new Promise((r) => setTimeout(r, 3000));
  for (const f of readdirSync(here).filter((n) => n.startsWith("bridge_") && n.endsWith(".py"))) await run(f, { BRIDGE_URL: `http://127.0.0.1:${port}`, BRIDGE_TOKEN: token, E2E_DIR: work });
  bridge.kill();
}
server.close();
rmSync(work, { recursive: true, force: true });
console.log(failed ? `\n✗ ${failed} scénario(s) en échec` : "\n✓ tous les scénarios de bout en bout passent");
process.exit(failed ? 1 : 0);
