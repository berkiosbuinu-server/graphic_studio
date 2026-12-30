import { generateSiteFiles } from "__ROOT__/bridge/engines/site/index.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
const st = { color: "#182230", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 8, borderColor: "#cbd5e1", borderWidth: 1 };
const w = (o) => ({ id: o.id, name: o.id, text: "", x: 0, y: 0, width: 360, height: 56, visible: true, locked: false, style: st, type: "input", componentId: "input.textfield", catalogType: "Champ de texte simple (TextField)", ...o });
const widgets = [
  w({ id: "ville", text: "Ville", y: 0, textField: { helper: "Ville de résidence", showCounter: true, transform: "capitalize", trim: true, collapseSpaces: true, suggestions: ["Kinshasa", "Lubumbashi", "Goma", "Gomme (test)", "Bukavu", "Éléphant"], placeholder: "Ex. Goma" }, validation: { maxLength: 20 } }),
  w({ id: "tel", text: "Téléphone", y: 90, textField: { variant: "filled", prefix: "+243", inputMode: "tel", enterNext: true, autocomplete: "tel", suffix: "RDC" } }),
  w({ id: "nom", text: "Nom complet", y: 180, textField: { variant: "underline", labelMode: "above", leadingIcon: "👤" }, validation: { required: true } }),
  w({ id: "pilule", text: "Recherche", y: 270, textField: { variant: "pill", boxEffect: "glow", leadingIcon: "🔍", accentColor: "#7c3aed", hAlign: "center" } }),
  w({ id: "ro", text: "Référence", y: 360, textField: { readOnly: true, helper: "Générée automatiquement", labelMode: "placeholder" } }),
  w({ id: "etroit", text: "Étroit", y: 450, width: 140, textField: { suffix: "kg", trailingIcon: "✓", showCounter: true } }),
];
const g = generateSiteFiles({ project: { name: "Démo", description: "Démo", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 600, height: 560 }, widgets }] } });
for (const [name, bytes] of g.files) { const p = path.join("__SITE__", name); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, bytes); }
console.log([...g.files.keys()].join(", "), "|", g.warnings.join(" | "));
