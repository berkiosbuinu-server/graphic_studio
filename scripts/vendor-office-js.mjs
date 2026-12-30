// Installe une copie LOCALE d'office.js pour que le volet Excel fonctionne sans Internet.
// À lancer UNE FOIS, avec une connexion Internet :   node scripts/vendor-office-js.mjs
// (télécharge le paquet npm officiel @microsoft/office-js dans un dossier temporaire, puis copie
//  son dossier dist dans office-addin/pane/vendor/office/). Ensuite le volet n'a plus besoin d'Internet.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "office-addin", "pane", "vendor", "office");
const tmp = mkdtempSync(path.join(os.tmpdir(), "berkios-office-js-"));
try {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  execFileSync(npm, ["install", "--prefix", tmp, "--no-audit", "--no-fund", "@microsoft/office-js"], { stdio: "inherit", shell: process.platform === "win32" });
  const dist = path.join(tmp, "node_modules", "@microsoft", "office-js", "dist");
  if (!existsSync(path.join(dist, "office.js"))) throw new Error("dist/office.js introuvable dans le paquet téléchargé.");
  mkdirSync(target, { recursive: true });
  cpSync(dist, target, { recursive: true });
  console.log(`office.js copié dans ${target}\nRedémarrez le Bridge : le volet Excel fonctionne maintenant hors ligne.`);
} catch (error) {
  console.error(`Échec : ${error?.message || error}\nVérifiez la connexion Internet puis relancez.`);
  process.exitCode = 1;
} finally { rmSync(tmp, { recursive: true, force: true }); }
