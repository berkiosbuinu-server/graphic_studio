#!/usr/bin/env node
// Génère bridge/engines/site/textfield.generated.mjs à partir de studio/src/model/textfield.ts, studio/src/textfield-dom.ts
// et studio/src/textfield.css. Le Studio et le site web partagent ainsi le même code (configuration, HTML, casse, suggestions,
// comportement dans le navigateur) : aucune copie à maintenir à la main.
//   node scripts/generate-site-textfield.mjs          → écrit le fichier
//   node scripts/generate-site-textfield.mjs --check  → échoue si le fichier généré n'est pas à jour
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = path.join(root, "studio/src/model/textfield.ts");
const DOM = path.join(root, "studio/src/textfield-dom.ts");
const CSS = path.join(root, "studio/src/textfield.css");
const OUT = path.join(root, "bridge/engines/site/textfield.generated.mjs");

function strip(file) {
  const originalWarn = process.emitWarning;
  process.emitWarning = () => {};
  try { return stripTypeScriptTypes(readFileSync(file, "utf8")); } finally { process.emitWarning = originalWarn; }
}

const BOOT = `
function start() { hydrateTextFields(document); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
`;

export function buildGenerated() {
  const model = strip(MODEL);
  // Le script du navigateur n'a ni import ni export : le modèle et le comportement sont concaténés dans une même fonction.
  const dom = strip(DOM).split("\n").filter((l) => !/^import\s/.test(l)).join("\n");
  const clientShared = `${model}\n${dom}`.replace(/^export\s+/gm, "");
  const css = readFileSync(CSS, "utf8").trim();
  const siteCss = `${css}
.tf-site { margin: 6px 0; }
.tf-site .tf-input { font-family: inherit; }
`;
  const header = "// FICHIER GÉNÉRÉ par scripts/generate-site-textfield.mjs depuis studio/src/model/textfield.ts, textfield-dom.ts et textfield.css — ne pas modifier à la main.\n";
  const clientJs = `/* BERKIOS GRAPHIC — champs de texte du site web (généré). */\n(function () {\n"use strict";\n${clientShared}\n${BOOT}})();\n`;
  return `${header}${model}\n\n/** Script à publier (textfield.js) : le même code que le Studio. */\nexport const TEXTFIELD_CLIENT_JS = ${JSON.stringify(clientJs)};\n/** Feuille de style des champs de texte (à ajouter à site.css). */\nexport const TEXTFIELD_CSS = ${JSON.stringify(siteCss)};\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = buildGenerated();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== text) { console.error("bridge/engines/site/textfield.generated.mjs n'est pas à jour : lancez node scripts/generate-site-textfield.mjs"); process.exit(1); }
    console.log("textfield.generated.mjs à jour");
  } else {
    writeFileSync(OUT, text);
    console.log(`écrit : ${path.relative(root, OUT)} (${text.length} octets)`);
  }
}
