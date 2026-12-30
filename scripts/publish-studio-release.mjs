// Publie l'installateur du Studio (build ATELIER) dans la console admin ExcelPro : page « Studio » → téléchargement par l'équipe.
// Usage : node scripts/publish-studio-release.mjs --email admin@exemple.com [--password ...] [--installer chemin.exe] [--notes "..."] [--api https://excelpro-api.berkios.online]
// Le mot de passe peut aussi venir de la variable EXCELPRO_PASSWORD (sinon il est demandé). Compte administrateur ExcelPro requis.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = (() => { const o = {}; const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : "true"; return o; })();
const fail = (m) => { console.error(`\n✗ ${m}\n`); process.exit(1); };

export function newestInstaller(dir) {
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => /\.(exe|msi)$/i.test(f)).map((f) => ({ f: path.join(dir, f), t: statSync(path.join(dir, f)).mtimeMs }));
  return files.sort((a, b) => b.t - a.t)[0]?.f ?? null;
}
async function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((res) => { rl.question(question, (a) => { rl.close(); res(a); }); if (hidden) rl._writeToOutput = () => {}; });
}

async function main() {
  const api = (args.api || process.env.EXCELPRO_API_URL || "https://excelpro-api.berkios.online").replace(/\/+$/, "");
  const email = args.email || process.env.EXCELPRO_EMAIL || fail("--email est requis (compte administrateur ExcelPro).");
  const password = args.password || process.env.EXCELPRO_PASSWORD || await ask("Mot de passe : ", true);
  const version = readFileSync(path.join(root, "VERSION.txt"), "utf8").trim();
  const installer = args.installer || newestInstaller(path.join(root, "desktop-tauri", "src-tauri", "target", "release", "bundle", "nsis")) || fail("Installateur introuvable : lancez  build-desktop-tauri.bat atelier  ou indiquez --installer.");
  if (!existsSync(installer)) fail(`Fichier introuvable : ${installer}`);
  const bytes = readFileSync(installer);
  const sha = createHash("sha256").update(bytes).digest("hex");
  console.log(`• ${path.basename(installer)} — ${(bytes.length / 1048576).toFixed(1)} Mo — SHA-256 ${sha}`);

  const login = await fetch(`${api}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  if (!login.ok) fail(`Connexion refusée (${login.status}).`);
  const { token, role } = await login.json();
  if (role !== "admin") fail("Ce compte n'est pas administrateur ExcelPro.");

  const form = new FormData();
  form.set("version", version); form.set("platform", "windows"); form.set("notes", args.notes || `Studio atelier ${version}`);
  form.set("file", new Blob([bytes]), path.basename(installer));
  const res = await fetch(`${api}/admin/studio/releases`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!res.ok) fail(`Publication refusée (${res.status}) : ${(await res.text()).slice(0, 300)}`);
  const out = await res.json();
  if (out.sha256 !== sha) fail(`Empreinte différente côté serveur (${out.sha256}) : envoi corrompu, recommencez.`);
  console.log(`✓ Publié : Studio ${out.version} — visible dans la console admin, page « Studio ». Empreinte vérifiée.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => fail(e.message));
