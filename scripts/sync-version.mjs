// Propage VERSION.txt (source unique de la version de la distribution) vers tous les fichiers qui la répètent.
// Usage : node scripts/sync-version.mjs   (depuis la racine du projet)
//         node scripts/sync-version.mjs 0.7.195   (écrit d'abord VERSION.txt)
// Ne touche ni au CHANGELOG ni à la note de tête du README : ils décrivent le contenu de la version et se rédigent à la main.
// `node scripts/check-consistency.mjs` vérifie ensuite que tout est aligné.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = (rel) => path.join(root, rel);
const read = (rel) => readFileSync(file(rel), "utf8");

if (process.argv[2]) {
  if (!/^\d+\.\d+\.\d+$/.test(process.argv[2])) { console.error("Version attendue au format X.Y.Z."); process.exit(1); }
  writeFileSync(file("VERSION.txt"), process.argv[2] + "\n");
}
const version = read("VERSION.txt").trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) { console.error(`VERSION.txt : « ${version} » n'est pas au format X.Y.Z.`); process.exit(1); }

const changed = [];
function edit(rel, fn) {
  const before = read(rel);
  const after = fn(before);
  if (after === before) return;
  writeFileSync(file(rel), after);
  changed.push(rel);
}
// Remplace exactement une occurrence ; échoue bruyamment si le motif a disparu (pas de synchronisation silencieusement incomplète).
function sub(text, re, replacement, rel) {
  if (!re.test(text)) throw new Error(`${rel} : motif introuvable (${re}).`);
  return text.replace(re, replacement);
}

for (const rel of ["studio/package.json", "bridge/package.json"]) {
  edit(rel, (t) => sub(t, /("version"\s*:\s*")\d+\.\d+\.\d+(")/, `$1${version}$2`, rel));
}
edit("studio/package-lock.json", (t) => {
  // Les deux premières occurrences : racine du lockfile et paquet « "" ». Les dépendances ne sont pas touchées.
  let n = 0;
  return t.replace(/("version"\s*:\s*")\d+\.\d+\.\d+(")/g, (m, a, b) => (n++ < 2 ? `${a}${version}${b}` : m));
});
edit("bridge/server.mjs", (t) => sub(t, /(const BRIDGE_VERSION = ")\d+\.\d+\.\d+(")/, `$1${version}$2`, "bridge/server.mjs"));
edit("bridge/README.md", (t) => sub(t, /^(# BERKIOS BRIDGE v)\d+\.\d+\.\d+/m, `$1${version}`, "bridge/README.md"));
edit("studio/src/main.ts", (t) => sub(t, /(const STUDIO_VERSION = ")\d+\.\d+\.\d+(")/, `$1${version}$2`, "studio/src/main.ts"));
edit("README.md", (t) => sub(t, /^(# BERKIOS GRAPHIC — v)\d+\.\d+\.\d+/m, `$1${version}`, "README.md"));
edit("office-addin/manifest.xml", (t) => sub(t, /(<Version>)\d+\.\d+\.\d+(\.\d+<\/Version>)/, `$1${version}$2`, "office-addin/manifest.xml"));

console.log(changed.length ? `✓ v${version} propagée dans :\n  - ${changed.join("\n  - ")}` : `✓ Tout était déjà en v${version}.`);
