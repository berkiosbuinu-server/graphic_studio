// Assemble src/*.mjs en un fichier unique sans module : dist/pdflab.js (IIFE → window.pdfLab) et dist/pdflab.mjs (ESM).
// Usage : node tools/build-bundle.mjs      (depuis pdflab/)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const order = ["utils", "flate", "colors", "units", "fontdata", "fonts", "pdfcore", "ttf", "images", "browser", "encrypt", "canvas", "styles", "flowables", "paragraph", "tables", "doctemplate", "graphics", "barcode", "qrcode", "forms", "session"];
let body = "";
const modNames = new Set(order);
for (const m of order) {
  let s = readFileSync(path.join(root, "src", m + ".mjs"), "utf8");
  const exported = [];
  // imports → déstructuration du registre du module source
  s = s.replace(/^import\s+\{([\s\S]*?)\}\s*from\s+["']\.\/(\w+)\.mjs["'];?\s*$/gm, (all, names, src) => {
    if (!modNames.has(src)) throw new Error(`${m} importe ${src} (hors ordre)`);
    const parts = names.split(",").map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\s+as\s+/, ": "));
    return `const { ${parts.join(", ")} } = __m_${src};`;
  });
  s = s.replace(/^export\s+\{([^}]*)\}\s*;?\s*$/gm, (all, names) => { for (const n of names.split(",")) { const t = n.trim(); if (t) exported.push(t.split(/\s+as\s+/)[0]); } return ""; });
  s = s.replace(/^export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z0-9_$]+)/gm, (all, kw, name) => { exported.push(name); return `${kw} ${name}`; });
  body += `\n// ───── ${m}.mjs ─────\nconst __m_${m} = (() => {\n${s}\nreturn { ${[...new Set(exported)].join(", ")} };\n})();\n`;
}
const names = [];
const idx = readFileSync(path.join(root, "src", "index.mjs"), "utf8");
for (const mm of idx.matchAll(/export\s+(?:\{([^}]*)\}|\*)\s+from\s+["']\.\/(\w+)\.mjs["']/g)) {
  if (mm[1]) for (const n of mm[1].split(",")) { const t = n.trim(); if (t) names.push([mm[2], t]); }
  else { const src = readFileSync(path.join(root, "src", mm[2] + ".mjs"), "utf8"); for (const e of src.matchAll(/^export\s+(?:async\s+function|function|class|const|let|var)\s+([A-Za-z0-9_$]+)/gm)) names.push([mm[2], e[1]]); for (const e of src.matchAll(/^export\s+\{([^}]*)\}\s*;?\s*$/gm)) for (const n of e[1].split(",")) { const t = n.trim().split(/\s+as\s+/).pop(); if (t) names.push([mm[2], t]); } }
}
const seen = new Set(), assigns = [];
for (const [mod, n] of names) { if (seen.has(n)) continue; seen.add(n); assigns.push(`${n}: __m_${mod}.${n}`); }
const obj = `{ ${assigns.join(", ")} }`;
const banner = `/*! pdfLab 1.0 — moteur PDF JavaScript calqué sur ReportLab (BERKIOS). Licence MIT. */\n`;
mkdirSync(path.join(root, "dist"), { recursive: true });
const exportsList = [...seen];
writeFileSync(path.join(root, "dist", "pdflab.js"), `${banner}(function (global) {\n"use strict";\n${body}\nglobal.pdfLab = ${obj};\n})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);\n`);
writeFileSync(path.join(root, "dist", "pdflab.mjs"), `${banner}${body}\nconst __api = ${obj};\nexport const { ${exportsList.join(", ")} } = __api;\nexport default __api;\n`);
console.log(`pdfLab : ${exportsList.length} exports → dist/pdflab.js, dist/pdflab.mjs`);
