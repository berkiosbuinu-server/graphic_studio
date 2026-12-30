// Vérifie que la version annoncée est la même partout et que la documentation suit.
// Usage : node scripts/check-consistency.mjs   (depuis la racine du projet)
// Sans dépendance. Code de sortie 1 si une incohérence est trouvée.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };

const version = read("VERSION.txt").trim();
check(/^\d+\.\d+\.\d+$/.test(version), `VERSION.txt : « ${version} » n'est pas au format X.Y.Z.`);

// Version du Studio = version de la distribution
const studio = JSON.parse(read("studio/package.json"));
check(studio.version === version, `studio/package.json : ${studio.version} ≠ VERSION.txt (${version}).`);

// README : titre principal et première note
const readme = read("README.md");
const title = readme.match(/^# BERKIOS GRAPHIC — v(\d+\.\d+\.\d+)/m);
check(title?.[1] === version, `README.md : titre principal en v${title?.[1] ?? "?"}, attendu v${version}.`);
check(readme.trimStart().startsWith(`> **v${version} :**`), `README.md : la première note doit commencer par « > **v${version} : ».`);

// CHANGELOG : l'entrée la plus récente
const changelog = read("CHANGELOG.md");
const top = changelog.match(/^## v(\d+\.\d+\.\d+)/m);
check(top?.[1] === version, `CHANGELOG.md : entrée la plus récente v${top?.[1] ?? "?"}, attendu v${version}.`);
const cmp = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const newer = [...changelog.matchAll(/^## v?(0\.7\.\d+)/gm)].map((m) => m[1]).filter((v) => cmp(v, version) > 0);
check(newer.length === 0, `CHANGELOG.md : entrée(s) plus récente(s) que VERSION.txt (${[...new Set(newer)].join(", ")}) — entrée mal placée ou VERSION.txt en retard.`);

// Notes de version : une par entrée du CHANGELOG depuis 0.5.19
const entries = [...changelog.matchAll(/^## v(0\.5\.(\d+))/gm)].filter((m) => Number(m[2]) >= 19).map((m) => m[1]);
for (const v of entries) check(existsSync(path.join(root, `RELEASE_NOTES_v${v}.md`)), `RELEASE_NOTES_v${v}.md est absent alors que le CHANGELOG décrit v${v}.`);

// Versions propres à chaque composant : le README du composant doit citer celle de son package.json
const components = [
  ["bridge", "bridge/README.md", /^# BERKIOS BRIDGE v(\d+\.\d+\.\d+)/m],
  ["backend", "backend/README.md", /^# Backend (?:de développement BERKIOS GRAPHIC|comptes et abonnements BERKIOS) v(\d+\.\d+\.\d+)/m],
];
for (const [name, readmePath, re] of components) {
  const pkg = JSON.parse(read(`${name}/package.json`)).version;
  const doc = read(readmePath).match(re)?.[1];
  check(doc === pkg, `${readmePath} : titre en v${doc ?? "?"}, package.json en ${pkg}.`);
}
check(read("backend/server.js").includes(`const VERSION = "${JSON.parse(read("backend/package.json")).version}"`), "backend/server.js : la constante VERSION diffère de backend/package.json.");

// Bannière du Studio, compilateur et générateur : plus aucun numéro de version figé hors des fichiers de référence
const brand = read("studio/src/main.ts").match(/const STUDIO_VERSION = "(\d+\.\d+\.\d+)"/);
check(brand?.[1] === version, `studio/src/main.ts : STUDIO_VERSION (affichée dans le pied du Studio) en v${brand?.[1] ?? "?"}, attendu v${version}.`);
const compilerVersion = JSON.parse(read("compiler/package.json")).version;
check(read("compiler/src/cli.mjs").includes(`const VERSION = "${compilerVersion}"`), "compiler/src/cli.mjs : la constante VERSION diffère de compiler/package.json.");
check(read("bridge/server.mjs").includes(`const BRIDGE_VERSION = "${JSON.parse(read("bridge/package.json")).version}"`), "bridge/server.mjs : BRIDGE_VERSION (/health) diffère de bridge/package.json.");
check(!/v0\.5\.\d+/.test(read("bridge/generator.mjs")), "bridge/generator.mjs : numéro de version de la distribution écrit en dur (utilisez DISTRIBUTION_VERSION).");
check(!/kind\s*===\s*["']inventory["']/.test(read("bridge/generator.mjs")), "bridge/generator.mjs : chemin spécialisé « inventory » réintroduit (un seul générateur pour tous les types d'application).");

const addin = read("office-addin/manifest.xml").match(/<Version>(\d+)\.(\d+)\.(\d+)\.\d+<\/Version>/);
check(addin && `${addin[1]}.${addin[2]}.${addin[3]}` === version, `office-addin/manifest.xml : version ${addin ? addin.slice(1, 4).join(".") : "?"} ≠ ${version}.`);

if (problems.length) {
  console.error(`✗ ${problems.length} incohérence(s) :\n` + problems.map((p) => "  - " + p).join("\n"));
  console.error("\nAstuce : `node scripts/sync-version.mjs` réaligne les numéros de version à partir de VERSION.txt (le CHANGELOG et la note de tête du README restent à rédiger).");
  process.exit(1);
}
console.log(`✓ Versions et documentation cohérentes (v${version}).`);
