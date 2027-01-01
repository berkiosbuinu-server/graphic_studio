// Reconstruit l'exemple « Gestion de stock » comme un projet BERKIOS ordinaire (schéma 1.3) :
// un modèle de données « produit » avec données initiales (seed), un tableau lié, des KPI et un formulaire.
// Il passe par le même générateur que n'importe quelle autre application (plus de cas spécial « inventory »).
// Usage (depuis la racine du projet) : node scripts/build-stock-example.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateFlutterProject, analyzeProject } from "../bridge/generator.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const old = JSON.parse(readFileSync(path.join(root, "examples", "visuel", "1.3", "gestion-stock.berkios.json"), "utf8"));
// Première exécution : on part des données de l'ancien modèle « inventory » ; ensuite, on réutilise le seed déjà présent.
const oldSeed = old.application?.seedData ?? [];
const seed = oldSeed.length
  ? oldSeed.map((p) => ({ sku: p.sku, nom: p.name, categorie: p.category, quantite: p.quantity, seuil: p.threshold, prixUnitaire: p.unitPrice }))
  : (old.dataModels?.[0]?.seed ?? []);

const w = (id, type, name, text, x, y, width, height, extra = {}) => ({ id, type, name, text, x, y, width, height, visible: true, locked: false, style: {}, ...extra });
const widgets = [
  w("title", "label", "titre", "Gestion du stock", 28, 24, 500, 46, { style: { fontSize: 28, fontWeight: "bold" } }),
  w("kpi-refs", "kpi", "kpi_references", "Références", 28, 88, 260, 96, { kpiDataModelId: "produit", kpiAggregation: "count", kpiUnit: "réf." }),
  w("kpi-units", "kpi", "kpi_unites", "Unités en stock", 308, 88, 260, 96, { kpiDataModelId: "produit", kpiField: "quantite", kpiAggregation: "sum", kpiUnit: "u." }),
  w("kpi-price", "kpi", "kpi_prix_moyen", "Prix unitaire moyen", 588, 88, 260, 96, { kpiDataModelId: "produit", kpiField: "prixUnitaire", kpiAggregation: "avg", kpiUnit: "USD" }),
  w("table", "table", "catalogue", "Catalogue des produits", 28, 204, 820, 420, { tableColumns: ["sku", "nom", "categorie", "quantite", "seuil", "prixUnitaire"], tableSearchable: true, tableSortable: true, binding: { modelId: "produit", field: "nom", direction: "read" } }),
  w("form-title", "label", "titre_ajout", "Ajouter un produit", 890, 204, 300, 34, { style: { fontSize: 20, fontWeight: "bold" } }),
  w("sku", "input", "nouveau_sku", "SKU", 890, 252, 300, 40, { inputKind: "text", validation: { required: true, minLength: 3, message: "Saisissez un SKU." } }),
  w("product", "input", "nouveau_produit", "Nom du produit", 890, 302, 300, 40, { inputKind: "text", validation: { required: true } }),
  w("category", "input", "nouvelle_categorie", "Catégorie", 890, 352, 300, 40, { inputKind: "text" }),
  w("quantity", "input", "nouvelle_quantite", "Quantité", 890, 402, 300, 40, { inputKind: "number", validation: { required: true, min: 0 } }),
  w("threshold", "input", "seuil_alerte", "Seuil d’alerte", 890, 452, 300, 40, { inputKind: "number", validation: { required: true, min: 0 } }),
  w("price", "input", "nouveau_prix", "Prix unitaire", 890, 502, 300, 40, { inputKind: "number", validation: { min: 0 } }),
  w("add", "button", "ajouter_produit", "Ajouter au stock", 890, 560, 300, 44, {
    style: { background: "#1570ef", color: "#ffffff", radius: 8, fontWeight: "bold", align: "center" },
    events: [{ event: "click", actions: [{ type: "data-create", modelId: "produit", values: { sku: "{{nouveau_sku}}", nom: "{{nouveau_produit}}", categorie: "{{nouvelle_categorie}}", quantite: "{{nouvelle_quantite}}", seuil: "{{seuil_alerte}}", prixUnitaire: "{{nouveau_prix}}" } }] }],
  }),
  w("note", "label", "note", "Les produits sont enregistrés dans une base SQLite locale à l’appareil.", 890, 616, 300, 60, { style: { fontSize: 12, color: "#667085" } }),
];

const project = {
  schemaVersion: "1.3", mode: "standalone", name: "Gestion de stock",
  description: "Exemple de gestion de stock : modèle de données SQLite avec données initiales, tableau lié (recherche, tri, modification, suppression), indicateurs et formulaire d’ajout.",
  author: old.author ?? "BERKIOS", appVersion: "1.0.0", targets: ["windows", "macos", "linux", "android"], edition: old.edition ?? "free",
  canvas: { width: 1280, height: 800, background: "#f8fafc" }, layout: { mode: "absolute" },
  dataModels: [{
    id: "produit", name: "Produit", persistence: "sqlite",
    fields: [
      { name: "sku", type: "string", required: true }, { name: "nom", type: "string", required: true }, { name: "categorie", type: "string" },
      { name: "quantite", type: "number", required: true, defaultValue: 0 }, { name: "seuil", type: "number", defaultValue: 5 }, { name: "prixUnitaire", type: "number" },
    ],
    seed,
  }],
  widgets,
  interfaces: [{ id: "main", name: "Stock", kind: "page", canvas: { width: 1280, height: 800, background: "#f8fafc" }, widgets }],
  activeInterfaceId: "main", mainInterfaceId: "main", createdAt: "2026-10-16T00:00:00.000Z", updatedAt: "2026-10-18T00:00:00.000Z",
};

const analysis = analyzeProject(project);
if (!analysis.ok) { console.error(analysis.errors.join("\n")); process.exit(1); }

writeFileSync(path.join(root, "examples", "visuel", "1.3", "gestion-stock.berkios.json"), JSON.stringify(project, null, 2) + "\n", "utf8");
const canonical = JSON.stringify(project, null, 2);
const envelope = { format: "BERKIOS_PACKAGE", packageVersion: "1.0", createdAt: "2026-10-18T00:00:00.000Z", mode: project.mode, targets: project.targets, integrity: `sha256:${createHash("sha256").update(canonical).digest("hex")}`, note: "Checksum SHA-256 pour détecter les corruptions accidentelles ; pas une signature numérique.", project };
writeFileSync(path.join(root, "examples", "visuel", "1.3", "gestion-stock.berkios"), JSON.stringify(envelope, null, 2) + "\n", "utf8");
await generateFlutterProject(project, path.join(root, "examples", "flutter", "gestion-stock-flutter"));
console.log(`Exemple reconstruit : ${seed.length} produits, générateur « ${analysis.summary.generator} ».`);
