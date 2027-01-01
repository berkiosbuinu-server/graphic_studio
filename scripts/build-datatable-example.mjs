// Génère examples/berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json — application « Suivi de stock » qui remplit et pilote un DataTable par le code.
// Usage : node scripts/build-datatable-example.mjs   (depuis la racine du projet ; Node 22.18+ exécute directement le TypeScript)
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { parseProject } = await import(pathToFileURL(path.join(root, "studio/src/model/project.ts")).href);
const outFile = path.join(root, "examples/berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json");

const W = 1200, H = 760;
const canvas = { width: W, height: H, background: "#f3f5f9" };
const S = (e = {}) => ({ color: "#1d2433", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...e });
const lines = (...l) => l.flat().join("\n");
const script = (id, source) => (source ? { language: "fr", target: id, source } : null);
const widget = (type, id, text, x, y, width, height, style, source, extra = {}) => ({ id, name: id, type, text, x, y, width, height, visible: true, locked: false, style, script: script(id, source), ...extra });
const label = (id, text, x, y, w, h, style = {}) => widget("label", id, text, x, y, w, h, S(style));
const button = (id, text, x, y, w, h, bg, source, style = {}) => widget("button", id, text, x, y, w, h, S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 10, fontSize: 14, ...style }), source);
const field = (id, placeholder, x, y, w) => widget("input", id, placeholder, x, y, w, 36, S({ background: "#ffffff", radius: 8, borderWidth: 1, borderColor: "#d0d5dd" }));
const card = (id, title, x, y, w, color) => [
  widget("panel", `${id}_fond`, "", x, y, w, 76, S({ background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e4e7ec" })),
  label(`${id}_titre`, title, x + 16, y + 10, w - 32, 20, { fontSize: 12, color: "#667085", fontWeight: "bold" }),
  label(id, "0", x + 16, y + 32, w - 32, 36, { fontSize: 28, fontWeight: "bold", color }),
];

const SEED = JSON.stringify([
  { ref: "A-001", produit: "Clavier mécanique", categorie: "Bureau", prix: 89.9, stock: 24, etat: "En stock", maj: "2026-11-02", alerte: 0 },
  { ref: "A-002", produit: "Souris sans fil", categorie: "Bureau", prix: 29.5, stock: 0, etat: "Rupture", maj: "2026-11-05", alerte: 1 },
  { ref: "B-014", produit: "Écran 27 pouces", categorie: "Écrans", prix: 249, stock: 4, etat: "Stock faible", maj: "2026-11-09", alerte: 1 },
  { ref: "B-020", produit: "Câble HDMI 2 m", categorie: "Câbles", prix: 9.9, stock: 150, etat: "En stock", maj: "2026-11-12", alerte: 0 },
  { ref: "C-007", produit: "Casque audio", categorie: "Audio", prix: 59, stock: 12, etat: "En stock", maj: "2026-11-14", alerte: 0 },
  { ref: "C-011", produit: "Webcam HD", categorie: "Audio", prix: 45.5, stock: 3, etat: "Stock faible", maj: "2026-11-15", alerte: 1 },
]);

const code = lines(
  "# ───────── Suivi de stock : un DataTable rempli et piloté uniquement par le code ─────────",
  "$seq = 100",
  "$noms = \"Clavier,Souris,Écran,Câble HDMI,Hub USB,Webcam,Casque,Imprimante,Scanner,Routeur\"",
  "$cats = \"Bureau,Bureau,Écrans,Câbles,Bureau,Audio,Audio,Impression,Impression,Réseau\"",
  "",
  "# Niveau d'un stock : Rupture (0), Stock faible (1 à 5) ou En stock.",
  "fonction niveau q",
  "  si \"$q\" <= 0 alors renvoyer \"Rupture\"",
  "  si \"$q\" <= 5 alors renvoyer \"Stock faible\"",
  "  renvoyer \"En stock\"",
  "",
  "# Une ligne du tableau : l'état et l'alerte sont calculés, la date est celle du jour.",
  "fonction ligne_stock ref nom cat prix qte",
  "  $etat = niveau \"$qte\"",
  "  choisir \"$al\" \"$qte\" <= 5 \"1\" \"0\"",
  "  aujourdhui \"$jour\"",
  "  dt-ajouter \"stock\" \"{$ref}\" \"{$nom}\" \"{$cat}\" \"{$prix}\" \"{$qte}\" \"{$etat}\" \"{$jour}\" \"{$al}\"",
  "",
  "# Chargement initial : colonnes typées, puis lignes JSON.",
  "fonction demarrer",
  "  dt-colonnes \"stock\" \"ref:Référence, produit:Produit, categorie:Catégorie:badge, prix:>Prix:monnaie:EUR, stock:>Stock:nombre:0, etat:Niveau:badge, maj:Mis à jour:date, alerte:Alerte:nombre\"",
  "  dt-colonne-visible \"stock\" alerte faux",
  `  dt-remplir "stock" '${SEED}'`,
  "  dt-pied \"stock\" stock somme",
  "  dt-trier \"stock\" produit croissant",
  "  actualiser",
  "  detail",
  "",
  "# Compteurs (cartes du haut) calculés par le tableau lui-même, sur toutes les lignes.",
  "fonction actualiser",
  "  dt-compter \"stock\" \"$n\" total",
  "  dt-calculer \"stock\" \"$u\" stock somme total",
  "  dt-calculer \"stock\" \"$a\" alerte somme total",
  "  set \"k_articles\" \"{$n}\"",
  "  set \"k_unites\" \"{$u}\"",
  "  set \"k_alertes\" \"{$a}\"",
  "",
  "fonction detail",
  "  dt-selection \"stock\" \"$id\"",
  "  si \"$id\" = \"\" alors set \"detail\" \"Cliquez sur une ligne pour la sélectionner.\"",
  "  sauf-si \"$id\" = \"\" alors detail_ligne",
  "",
  "fonction detail_ligne",
  "  dt-selection-valeur \"stock\" produit \"$p\"",
  "  dt-selection-valeur \"stock\" stock \"$q\"",
  "  dt-selection-valeur \"stock\" etat \"$e\"",
  "  set \"detail\" \"Sélection : {$p} — {$q} en stock ({$e})\"",
  "",
  "# Un article au hasard (noms, catégories, prix et quantités tirés au sort).",
  "fonction article_hasard",
  "  entier-aleatoire \"$k\" 1 10",
  "  liste-element \"$noms\" \"$k\" \"$nom\"",
  "  liste-element \"$cats\" \"$k\" \"$cat\"",
  "  entier-aleatoire \"$prix\" 5 400",
  "  entier-aleatoire \"$qte\" 0 80",
  "  increment \"$seq\" 1",
  "  ligne_stock \"R-{$seq}\" \"{$nom} {$seq}\" \"{$cat}\" \"{$prix}\" \"{$qte}\"",
  "",
  "fonction generer n",
  "  dt-chargement \"stock\" vrai",
  "  repeter 200 article_hasard",
  "  dt-chargement \"stock\" faux",
  "  actualiser",
  "",
  "fonction ajouter_article",
  "  obligatoire \"f_nom\" \"f_prix\" \"f_qte\"",
  "  est-nombre \"f_prix\" \"$okp\"",
  "  verifier \"$okp\" = \"true\" \"Le prix doit être un nombre.\"",
  "  est-nombre \"f_qte\" \"$okq\"",
  "  verifier \"$okq\" = \"true\" \"La quantité doit être un nombre.\"",
  "  verifier \"f_qte\" >= 0 \"La quantité ne peut pas être négative.\"",
  "  increment \"$seq\" 1",
  "  ligne_stock \"N-{$seq}\" \"{f_nom}\" \"{f_cat}\" \"{f_prix}\" \"{f_qte}\"",
  "  dt-derniere-ligne \"stock\" \"$id\"",
  "  dt-selectionner \"stock\" \"$id\"",
  "  set \"f_nom\" \"\"",
  "  set \"f_prix\" \"\"",
  "  set \"f_qte\" \"\"",
  "  actualiser",
  "  detail",
  "  message \"Article ajouté.\"",
  "",
  "fonction reapprovisionner",
  "  dt-selection \"stock\" \"$id\"",
  "  verifier \"$id\" != \"\" \"Sélectionnez d'abord un article dans le tableau.\"",
  "  dt-valeur \"stock\" \"$id\" stock \"$q\"",
  "  increment \"$q\" 10",
  "  $etat = niveau \"$q\"",
  "  choisir \"$al\" \"$q\" <= 5 \"1\" \"0\"",
  "  aujourdhui \"$jour\"",
  "  dt-modifier \"stock\" \"$id\" stock \"$q\"",
  "  dt-modifier \"stock\" \"$id\" etat \"$etat\"",
  "  dt-modifier \"stock\" \"$id\" alerte \"$al\"",
  "  dt-modifier \"stock\" \"$id\" maj \"$jour\"",
  "  actualiser",
  "  detail",
  "",
  "fonction supprimer_selection",
  "  dt-supprimer-selection \"stock\" \"$n\"",
  "  verifier \"$n\" > 0 \"Aucune ligne sélectionnée.\"",
  "  actualiser",
  "  detail",
  "",
  "fonction exporter",
  "  dt-exporter \"stock\" \"$csv\" csv",
  "  telecharger \"stock.csv\" \"$csv\"",
  "",
  "fonction filtrer_niveau niveau",
  "  dt-filtres-effacer \"stock\"",
  "  dt-filtrer \"stock\" etat \"{$niveau}\"",
);

const widgets = [
  label("titre", "📦 Suivi de stock", 40, 18, 600, 40, { fontSize: 30, fontWeight: "bold" }),
  label("aide", "Un DataTable rempli et piloté par le code : clic sur un titre pour trier, recherche, pages, sélection.", 40, 58, 900, 22, { fontSize: 14, color: "#667085" }),
  ...card("k_articles", "ARTICLES", 40, 96, 250, "#1d2433"),
  ...card("k_unites", "UNITÉS EN STOCK", 306, 96, 250, "#2563eb"),
  ...card("k_alertes", "À RÉAPPROVISIONNER", 572, 96, 250, "#b42318"),
  widget("datatable", "stock", "Tableau de données", 40, 190, 782, 470, S({ background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e4e7ec" }), lines(
    "quand chargement", "  demarrer", "",
    "quand changement", "  detail", "",
    "quand clic", "  detail",
  ), { dtSelection: "multiple", dtEditable: true, dtPageSize: 10, dtDensity: "normal", dtStriped: true, dtSearchable: true, dtStickyHeader: true }),
  label("detail", "Cliquez sur une ligne pour la sélectionner.", 40, 672, 782, 26, { fontSize: 14, color: "#344054", fontWeight: "bold" }),

  widget("panel", "form_fond", "", 846, 96, 314, 276, S({ background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e4e7ec" })),
  label("form_titre", "Nouvel article", 862, 106, 280, 24, { fontSize: 16, fontWeight: "bold" }),
  field("f_nom", "Désignation", 862, 138, 282),
  widget("dropdown", "f_cat", "Catégorie", 862, 182, 282, 36, S({ background: "#ffffff", radius: 8, borderWidth: 1, borderColor: "#d0d5dd" }), null, { options: ["Bureau", "Écrans", "Câbles", "Audio", "Impression", "Réseau"] }),
  field("f_prix", "Prix (€)", 862, 226, 136),
  field("f_qte", "Quantité", 1008, 226, 136),
  button("b_ajouter", "➕ Ajouter au tableau", 862, 276, 282, 40, "#2563eb", lines("quand clic", "  ajouter_article")),
  label("form_aide", "L'article est ajouté par dt-ajouter, puis sélectionné.", 862, 326, 282, 36, { fontSize: 12, color: "#667085" }),

  widget("panel", "act_fond", "", 846, 388, 314, 310, S({ background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e4e7ec" })),
  label("act_titre", "Actions", 862, 398, 280, 24, { fontSize: 16, fontWeight: "bold" }),
  button("b_reappro", "＋10 au stock (sélection)", 862, 430, 282, 36, "#0b7a3e", lines("quand clic", "  reapprovisionner")),
  button("b_suppr", "🗑 Supprimer la sélection", 862, 474, 282, 36, "#b42318", lines("quand clic", "  supprimer_selection")),
  button("b_faible", "Stock faible", 862, 522, 136, 34, "#a65f00", lines("quand clic", "  filtrer_niveau \"Stock faible\"")),
  button("b_rupture", "Rupture", 1008, 522, 136, 34, "#d92d20", lines("quand clic", "  filtrer_niveau \"Rupture\"")),
  button("b_tous", "Tout afficher", 862, 564, 282, 34, "#475467", lines("quand clic", "  dt-filtres-effacer \"stock\"")),
  button("b_gen", "🎲 Générer 200 articles", 862, 610, 282, 36, "#7c3aed", lines("quand clic", "  generer 200")),
  button("b_csv", "⬇ Exporter en CSV", 862, 654, 282, 34, "#1d2433", lines("quand clic", "  exporter")),
];

const project = {
  schemaVersion: "1.3", mode: "standalone",
  name: "Suivi de stock — DataTable",
  description: "Application de suivi de stock : un DataTable (tableau de données moderne) entièrement rempli et piloté par le code BERKIOS — colonnes typées, JSON, ajout, modification, suppression, filtres, sélection, totaux, export CSV.",
  author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", primaryLanguage: "fr", availableLanguages: ["fr"], codeLanguage: "fr",
  targets: ["windows", "macos", "linux", "android", "ios"], edition: "pro",
  canvas, layout: { mode: "absolute" }, dataModels: [], mainInterfaceId: "main", activeInterfaceId: "main",
  widgets,
  interfaces: [{ id: "main", name: "Suivi de stock", kind: "page", canvas, layout: { mode: "absolute" }, script: { language: "fr", source: code }, widgets }],
};
const parsed = parseProject(project);
if (!parsed.project) throw new Error(`Projet invalide : ${JSON.stringify(parsed.errors ?? parsed)}`);
writeFileSync(outFile, JSON.stringify(parsed.project, null, 2) + "\n");
console.log(`✓ ${path.relative(root, outFile)} (${parsed.project.widgets.length} composants)`);
