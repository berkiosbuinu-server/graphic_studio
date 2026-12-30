#!/usr/bin/env node
import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const year = Number(process.argv[2]);
if (!Number.isInteger(year) || year < 2026 || year > 2100) {
  console.error("Usage: node scripts/set-product-year.mjs 2027");
  process.exit(1);
}
const configPath = path.join(root, "desktop-tauri/src-tauri/tauri.conf.json");
const config = JSON.parse(await readFile(configPath, "utf8"));
const currentYear = Number(String(config.productName).match(/(20\d{2})$/)?.[1]);
if (!Number.isInteger(currentYear)) throw new Error("Impossible de déterminer l'année actuelle du produit depuis tauri.conf.json.");
if (currentYear === year) { console.log(`BERKIOS GRAPHIC STUDIO ${year} est déjà configuré.`); process.exit(0); }
const oldRelease = `RELEASE_${currentYear}.md`;
const newRelease = `RELEASE_${year}.md`;
const oldBuild = `build-release-${currentYear}.bat`;
const newBuild = `build-release-${year}.bat`;
const oldRootRelease = `RELEASE_BERKIOS_GRAPHIC_${currentYear}.md`;
const newRootRelease = `RELEASE_BERKIOS_GRAPHIC_${year}.md`;
const targets = [
  "studio/src/welcome.ts",
  "studio/index.html",
  "studio/src/main.ts",
  "desktop-tauri/src-tauri/src/main.rs",
  "desktop-tauri/src-tauri/Cargo.toml",
  "desktop-tauri/src-tauri/tauri.conf.json",
  "desktop-tauri/package.json",
  "desktop-tauri/README.md",
  `desktop-tauri/${oldRelease}`,
  `desktop-tauri/${oldBuild}`,
  oldRootRelease,
  "build-desktop-tauri.bat",
];
for (const relative of targets) {
  const file = path.join(root, relative);
  let source = await readFile(file, "utf8");
  source = source.replaceAll(String(currentYear), String(year));
  await writeFile(file, source, "utf8");
}
await rename(path.join(root, `desktop-tauri/${oldRelease}`), path.join(root, `desktop-tauri/${newRelease}`));
await rename(path.join(root, `desktop-tauri/${oldBuild}`), path.join(root, `desktop-tauri/${newBuild}`));
await rename(path.join(root, oldRootRelease), path.join(root, newRootRelease));
console.log(`Identité annuelle mise à jour : BERKIOS GRAPHIC STUDIO ${year}.`);
console.log("La version technique reste indépendante : mettez-la à jour séparément dans VERSION.txt et les manifestes.");
