import { generateSiteFiles } from "__ROOT__/bridge/engines/site/index.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
const st = { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 6, borderColor: "#d0d5dd", borderWidth: 1 };
const w = (o) => ({ id: o.id, name: o.id, text: "", x: 0, y: 0, width: 400, height: 220, visible: true, locked: false, style: st, type: "input", componentId: "input.textarea", catalogType: "TextArea", ...o });
const widgets = [
  w({ id: "msg", text: "Votre message", y: 0, textArea: { rich: true, html: "<b>Bonjour</b> <mark style=\"background-color:#fff59d\">le monde</mark><br>ligne 2<script>window.__pwn=1</script>", placeholder: "Écrivez…", vAlign: "bottom", hAlign: "center", borderStyle: "dashed", borderColor: "#ff0000", textEffect: "glow", boxEffect: "shadow" } }),
  w({ id: "vert", text: "Vertical", y: 260, textArea: { rich: false, html: "Texte vertical", orientation: "vertical-rl", scroll: "always", maxLength: 40 } }),
  w({ id: "ro", text: "Lecture seule", y: 520, textArea: { readOnly: true, html: "<i>Non modifiable</i>" } }),
];
const g = generateSiteFiles({ project: { name: "Démo", description: "Démo", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 900 }, widgets }] } });
for (const [name, bytes] of g.files) { const p = path.join("__SITE__", name); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, bytes); }
console.log([...g.files.keys()].join(", "), "|", g.warnings.join(" | "));
