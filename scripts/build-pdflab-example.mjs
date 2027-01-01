// Génère examples/Library/pdflab/pdflab-facture.berkios.json : générateur de facture PDF construit avec la bibliothèque « pdflab ».
// Usage : node scripts/build-requeto-example.mjs   (depuis la racine du projet)
// L'exemple embarque la bibliothèque (libraries-repo/libraries/pdflab.bkl) : il s'ouvre sans rien installer.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "examples/Library/pdflab");
mkdirSync(outDir, { recursive: true });
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/application-meteo.berkios.json"), "utf8"));
const lib = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/pdflab.bkl"), "utf8"));
const tpl = base.interfaces[0].widgets.find((w) => w.id === "titre");
const inTpl = base.interfaces[0].widgets.find((w) => w.id === "ville");
const btnTpl = base.interfaces[0].widgets.find((w) => w.id === "btn_rechercher");

const S = (extra) => ({ color: "#e2e8f0", background: "transparent", fontSize: 18, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...extra });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const script = (id, source) => ({ language: "fr", target: id, source });
const label = (id, text, x, y, w, h, style) => make(tpl, id, text, x, y, w, h, { style: S(style), script: null });
const input = (id, placeholder, x, y, w, h) => make(inTpl, id, placeholder, x, y, w, h, { script: null, style: S({ color: "#f8fafc", background: "#1e293b", fontSize: 17, radius: 10, borderColor: "#334155", borderWidth: 1 }) });
const button = (id, text, x, y, w, h, bg, source) => make(btnTpl, id, text, x, y, w, h, { script: script(id, source), style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize: 16 }) });

const BUILD = [
  '  copier "client" "$c"',
  '  copier "objet" "$o"',
  '  si "$c" = "" alors set "$c" "Client"',
  '  copier "d1" "$d1"', '  copier "q1" "$q1"', '  copier "p1" "$p1"',
  '  copier "d2" "$d2"', '  copier "q2" "$q2"', '  copier "p2" "$p2"',
  '  pdf nouveau "Facture"',
  '  pdf titre "Facture"',
  '  pdf fiche "Client;{$c}|Objet;{$o}"',
  '  pdf espace 8',
  '  pdf tableau "Désignation;Qté;Prix|{$d1};{$q1};{$p1}|{$d2};{$q2};{$p2}"',
  '  pdf qr "https://berkios.example/facture" 25 M',
  '  pdf numerotation "Page {page} / {pages}"',
];
const mk = (title, last) => ["# BERKIOS CODE — " + title + " (bibliothèque pdfLab)", "quand clic", ...BUILD, ...last].join("\n");
const PREVIEW = mk("aperçu de la facture", ['  pdf apercu', '  set "etat" "👁 Aperçu ouvert (Imprimer / Télécharger depuis la fenêtre)"']);
const PRINT = mk("impression directe", ['  pdf imprimer', '  set "etat" "🖨 Impression lancée"']);
const SAVE = mk("téléchargement", ['  pdf telecharger "facture.pdf"', '  set "etat" "💾 facture.pdf enregistré"']);
const SECURE = mk("téléchargement protégé", ['  pdf proteger "ouvrir123" "admin456" "copie,modification"', '  pdf telecharger "facture-protegee.pdf"', '  set "etat" "🔒 facture-protegee.pdf enregistré (mot de passe : ouvrir123)"']);

const widgets = [
  label("titre", "📄 Facture PDF avec pdfLab", 40, 14, 880, 52, { fontSize: 34, fontWeight: "bold", align: "center", color: "#f8fafc" }),
  label("sous_titre", "pdf nouveau · titre · fiche · tableau · qr · numerotation · apercu · imprimer · telecharger · proteger", 40, 66, 880, 28, { fontSize: 15, align: "center", color: "#94a3b8" }),
  input("client", "Client", 40, 108, 430, 46),
  input("objet", "Objet de la facture", 490, 108, 430, 46),
  input("d1", "Désignation 1", 40, 170, 430, 46), input("q1", "Qté", 490, 170, 200, 46), input("p1", "Prix", 710, 170, 210, 46),
  input("d2", "Désignation 2", 40, 226, 430, 46), input("q2", "Qté", 490, 226, 200, 46), input("p2", "Prix", 710, 226, 210, 46),
  button("b_apercu", "👁 Aperçu", 40, 300, 210, 54, "#2563eb", PREVIEW),
  button("b_imprimer", "🖨 Imprimer", 262, 300, 210, 54, "#16a34a", PRINT),
  button("b_telecharger", "💾 Télécharger", 484, 300, 210, 54, "#475569", SAVE),
  button("b_protege", "🔒 Protégé", 706, 300, 214, 54, "#b45309", SECURE),
  label("etat", "Remplissez la facture puis choisissez une action.", 40, 380, 880, 40, { fontSize: 20, fontWeight: "bold", color: "#fbbf24" }),
  label("aide", "Studio : fenêtre d'aperçu avec Imprimer / Télécharger. Application exportée : moteur du protocole + client (services pdf.*).", 40, 640, 880, 26, { fontSize: 13, color: "#64748b" }),
];

const canvas = { width: 960, height: 700, background: "#0f172a" };
const project = {
  schemaVersion: "1.3", mode: "standalone", name: "Facture PDF (pdfLab)",
  description: "Générateur de facture PDF construit avec la bibliothèque « pdflab » : saisie, aperçu, impression, téléchargement et version protégée par mot de passe.",
  author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0",
  primaryLanguage: "fr", availableLanguages: ["fr", "en", "es", "sw"], codeLanguage: "fr",
  targets: ["windows", "macos", "linux", "android", "ios"], edition: "pro",
  canvas, layout: { mode: "absolute" }, dataModels: [],
  mainInterfaceId: "main", activeInterfaceId: "main",
  interfaces: [{ id: "main", name: "Facture", kind: "page", canvas, layout: { mode: "absolute" }, widgets }],
  widgets, libraries: [lib],
  createdAt: "2026-11-09T00:00:00.000Z", updatedAt: "2026-11-09T00:00:00.000Z",
};
writeFileSync(path.join(outDir, "pdflab-facture.berkios.json"), JSON.stringify(project, null, 2) + "\n");
console.log(`✓ examples/Library/pdflab/pdflab-facture.berkios.json (${widgets.length} composants, bibliothèque pdflab ${lib.version})`);
