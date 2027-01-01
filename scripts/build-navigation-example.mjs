// Génère examples/berkios-code/1.3/navigation/atelier-navigation.berkios.json — application de démonstration des 7 composants « Navigation & menus ».
// Usage : node scripts/build-navigation-example.mjs   (depuis la racine du projet)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "examples/berkios-code/1.3/navigation/atelier-navigation.berkios.json");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/chargement-bienvenue.berkios.json"), "utf8"));
const counter = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.3/evenements/01-compteur.berkios.json"), "utf8"));
const multi = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.2/multi-interface.berkios.json"), "utf8"));
const stock = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.3/gestion-stock.berkios.json"), "utf8"));
const tplLabel = counter.interfaces[0].widgets.find((w) => w.type === "label");
const tplButton = counter.interfaces[0].widgets.find((w) => w.type === "button");
const tplPanel = multi.interfaces.flatMap((i) => i.widgets).find((w) => w.type === "panel");
const tplTable = (stock.interfaces?.flatMap((i) => i.widgets) ?? stock.widgets).find((w) => w.type === "table");

const W = 980, H = 720, BG = "#f1f5f9";
const canvas = { width: W, height: H, background: BG };
const S = (e = {}) => ({ color: "#0f172a", background: "transparent", fontSize: 16, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...e });
const lines = (...l) => l.flat().join("\n");
const script = (id, source) => ({ language: "fr", target: id, source });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, style = {}) => make(tplLabel, id, text, x, y, w, h, { style: S(style), script: null });
const button = (id, text, x, y, w, h, bg, source, extra = {}) => make(tplButton, id, text, x, y, w, h, {
  style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize: 16 }),
  script: source ? script(id, source) : null, ...extra,
});
/** Bouton de navigation : action « open-interface » (comprise par le Studio, Flutter et l’export site web). */
const goTo = (id, text, x, y, w, h, bg, target, fontSize = 16) => make(tplButton, id, text, x, y, w, h, {
  style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize }), script: null, buttonAction: { type: "open-interface", targetInterfaceId: target },
});
const card = (id, x, y, w, h) => make(tplPanel, id, "", x, y, w, h, { style: S({ background: "#ffffff", radius: 14, borderColor: "#e2e8f0", borderWidth: 1 }) });
const NAV_STYLE = { background: "#ffffff", radius: 10, borderColor: "#cbd5e1", borderWidth: 1, fontSize: 15 };
const navWidget = (componentId, id, text, x, y, w, h, extra = {}) => make(tplPanel, id, text, x, y, w, h, { componentId, style: S(NAV_STYLE), ...extra });

// ── Les 5 interfaces et leurs liens ──
const PAGES = [["accueil", "Accueil", "🏠"], ["catalogue", "Catalogue", "📦"], ["produit", "Produit", "⌨️"], ["panier", "Panier", "🛒"], ["aide", "Aide", "❓"]];
const TAB_OPTIONS = [["accueil", "Accueil"], ["catalogue", "Catalogue"], ["produit", "Produit"], ["panier", "Panier"], ["aide", "Aide"]].map(([id, name]) => `${name}|@${id}`);
const SIDE_OPTIONS = PAGES.map(([id, name, icon]) => `${icon} ${name}|@${id}`);

/** En-tête commun : onglets, ◀ Précédent / Suivant ▶ et fil d’Ariane. */
const header = (p) => [
  navWidget("navigation.tabbar", `${p}_onglets`, "", 30, 12, 920, 46, { options: TAB_OPTIONS }),
  button(`${p}_prec`, "◀ Précédent", 30, 68, 140, 38, "#475569", null, { componentId: "navigation.back" }),
  button(`${p}_suiv`, "Suivant ▶", 180, 68, 140, 38, "#475569", null, { componentId: "navigation.forward" }),
  navWidget("navigation.breadcrumb.trail", `${p}_ariane`, "", 340, 68, 610, 38),
];
const title = (p, text, sub) => [
  label(`${p}_titre`, text, 30, 118, 920, 38, { fontSize: 28, fontWeight: "bold" }),
  label(`${p}_sous`, sub, 30, 156, 920, 24, { fontSize: 14, color: "#475569" }),
];

// ═══ Accueil ═══
const accueil = [
  ...header("acc"),
  ...title("acc", "Boutique BERKIOS — atelier de navigation", "Une mini-boutique en 5 interfaces qui utilise les 7 composants « Navigation & menus »."),
  card("acc_carte", 30, 196, 580, 300),
  label("acc_t0", "Ce que vous pouvez essayer", 50, 208, 540, 28, { fontSize: 18, fontWeight: "bold" }),
  label("acc_t1", "• Onglets (en haut) : cliquez, ou utilisez les flèches ← → au clavier.", 50, 246, 540, 26, { fontSize: 14 }),
  label("acc_t2", "• Fil d’Ariane : il suit le chemin réellement parcouru.", 50, 278, 540, 26, { fontSize: 14 }),
  label("acc_t3", "• ◀ Précédent / Suivant ▶ : l’historique des interfaces visitées.", 50, 310, 540, 26, { fontSize: 14 }),
  label("acc_t4", "• Barre latérale : dans « Catalogue » et « Aide ».", 50, 342, 540, 26, { fontSize: 14 }),
  label("acc_t5", "• Pagination : pilote le tableau du catalogue (8 lignes par page).", 50, 374, 540, 26, { fontSize: 14 }),
  label("acc_t6", "• Menu contextuel : clic droit sur la zone à droite (appui long sur mobile).", 50, 406, 540, 26, { fontSize: 14 }),
  navWidget("navigation.contextmenu", "acc_menu", "Zone de menu contextuel", 640, 196, 310, 150, {
    options: ["Ouvrir le catalogue|@catalogue", "Voir mon panier|@panier", "Documentation BERKIOS|https://docs.berkios.online", "Masquer l’astuce|#acc_astuce"],
    style: S({ ...NAV_STYLE, background: "#eff6ff", borderColor: "#93c5fd", fontWeight: "bold" }),
  }),
  label("acc_astuce", "💡 Astuce : « Masquer l’astuce » dans le menu contextuel cache ce message.", 640, 364, 310, 70, { fontSize: 14, background: "#fef9c3", radius: 10, color: "#713f12" }),
  goTo("acc_go", "Découvrir le catalogue →", 30, 530, 280, 56, "#2563eb", "catalogue", 18),
];

// ═══ Catalogue ═══
const PRODUITS = [
  ["Clavier mécanique K85", "Périphériques", "89,00 €", "24"], ["Souris sans fil M3", "Périphériques", "29,90 €", "58"], ["Écran 27 pouces QHD", "Écrans", "249,00 €", "9"],
  ["Casque audio ANC", "Audio", "129,00 €", "17"], ["Webcam 1080p", "Périphériques", "49,90 €", "31"], ["Station d’accueil USB-C", "Accessoires", "99,00 €", "12"],
  ["Enceinte Bluetooth", "Audio", "59,00 €", "40"], ["Disque SSD 1 To", "Stockage", "89,90 €", "22"], ["Clé USB 128 Go", "Stockage", "14,90 €", "120"],
  ["Hub USB 3.0", "Accessoires", "19,90 €", "75"], ["Tapis de souris XL", "Accessoires", "12,90 €", "88"], ["Micro USB cardioïde", "Audio", "79,00 €", "14"],
  ["Lampe de bureau LED", "Accessoires", "34,90 €", "27"], ["Support d’écran double", "Accessoires", "69,00 €", "11"], ["Câble HDMI 2 m", "Accessoires", "9,90 €", "200"],
  ["Routeur Wi‑Fi 6", "Réseau", "89,00 €", "19"], ["Switch 8 ports", "Réseau", "39,90 €", "33"], ["Batterie externe 20 000 mAh", "Accessoires", "44,90 €", "46"],
  ["Imprimante laser", "Bureautique", "159,00 €", "6"], ["Scanner à plat", "Bureautique", "119,00 €", "8"], ["Chaise ergonomique", "Mobilier", "219,00 €", "5"],
  ["Bureau réglable", "Mobilier", "349,00 €", "4"], ["Onduleur 650 VA", "Réseau", "74,00 €", "13"], ["Carte SD 256 Go", "Stockage", "24,90 €", "64"],
  ["Casque de réalité virtuelle", "Audio", "299,00 €", "3"], ["Manette de jeu", "Périphériques", "39,00 €", "37"], ["Tablette graphique", "Périphériques", "69,00 €", "15"],
  ["Lecteur de cartes", "Accessoires", "17,90 €", "52"], ["Ventilateur USB", "Accessoires", "11,90 €", "61"], ["Ruban LED", "Accessoires", "15,90 €", "44"],
];
const PAGE_SIZE = 8;
const PAGES_COUNT = Math.ceil(PRODUITS.length / PAGE_SIZE);
const catalogue = [
  ...header("cat"),
  navWidget("layout.sidebar.navigation", "cat_lateral", "Navigation", 30, 122, 210, 330, { options: SIDE_OPTIONS }),
  make(tplTable, "cat_tableau", "Catalogue des produits", 260, 122, 690, 400, {
    style: S({ background: "#ffffff" }), binding: undefined, tableSearchable: false, tableSortable: true, tablePagination: true,
    tableColumns: ["Produit", "Catégorie", "Prix", "Stock"], tableRowsText: PRODUITS.map((r) => r.join("; ")).join("\n"),
  }),
  navWidget("navigation.pagination", "cat_pagination", "Pagination du catalogue", 260, 534, 690, 76, {
    pageCount: PAGES_COUNT, pageCurrent: 1, pageTargetId: "cat_tableau",
    script: script("cat_pagination", lines("quand changement", '  copier "cat_pagination" "$p"', `  set "cat_info" "Page {$p} sur ${PAGES_COUNT} — ${PAGE_SIZE} produits par page"`)),
  }),
  label("cat_info", `Page 1 sur ${PAGES_COUNT} — ${PAGE_SIZE} produits par page`, 260, 630, 480, 30, { fontSize: 15, color: "#475569" }),
  goTo("cat_voir", "Voir un produit →", 760, 624, 190, 48, "#2563eb", "produit"),
  label("cat_aide", "Cliquez sur les pages sous le tableau ; le texte « Page n sur 4 » sous le tableau est mis à jour par le script du composant.", 30, 470, 210, 120, { fontSize: 13, color: "#475569" }),
];

// ═══ Produit ═══
const produit = [
  ...header("prd"),
  ...title("prd", "Clavier mécanique K85", "Fiche produit — le fil d’Ariane montre d’où vous venez."),
  card("prd_carte", 30, 196, 600, 300),
  label("prd_prix", "89,00 €", 50, 212, 300, 44, { fontSize: 34, fontWeight: "bold", color: "#1d4ed8" }),
  label("prd_stock", "En stock : 24 unités", 50, 262, 300, 26, { fontSize: 14, color: "#15803d" }),
  label("prd_desc", "Switchs mécaniques silencieux, rétroéclairage blanc, câble USB-C détachable. Format compact 75 %.", 50, 300, 560, 70, { fontSize: 15 }),
  label("prd_msg", "", 50, 440, 560, 30, { fontSize: 16, fontWeight: "bold", color: "#15803d" }),
  navWidget("navigation.contextmenu", "prd_menu", "Actions sur le produit", 660, 196, 290, 150, {
    options: ["Ajouter au panier|@panier", "Comparer (catalogue)|@catalogue", "Partager|https://docs.berkios.online", "Masquer la description|#prd_desc"],
    style: S({ ...NAV_STYLE, background: "#eff6ff", borderColor: "#93c5fd", fontWeight: "bold" }),
  }),
  goTo("prd_ajout", "Ajouter au panier", 30, 520, 260, 56, "#16a34a", "panier", 18),
  button("prd_retour", "◀ Retour", 310, 520, 200, 56, "#475569", null, { componentId: "navigation.back", style: S({ color: "#ffffff", background: "#475569", fontWeight: "bold", align: "center", radius: 12, fontSize: 18 }) }),
];

// ═══ Panier ═══
const panier = [
  ...header("pan"),
  ...title("pan", "Votre panier", "Le fil d’Ariane indique : Accueil › Catalogue › Produit › Panier si vous avez suivi le parcours."),
  card("pan_carte", 30, 196, 600, 260),
  label("pan_l1", "1 × Clavier mécanique K85", 50, 214, 380, 28, { fontSize: 16 }),
  label("pan_p1", "89,00 €", 450, 214, 160, 28, { fontSize: 16, align: "right" }),
  label("pan_l2", "Livraison standard", 50, 254, 380, 28, { fontSize: 16 }),
  label("pan_p2", "5,90 €", 450, 254, 160, 28, { fontSize: 16, align: "right" }),
  label("pan_l3", "Total", 50, 330, 380, 36, { fontSize: 22, fontWeight: "bold" }),
  label("pan_p3", "94,90 €", 450, 330, 160, 36, { fontSize: 22, fontWeight: "bold", align: "right", color: "#1d4ed8" }),
  label("pan_msg", "", 50, 400, 560, 30, { fontSize: 16, fontWeight: "bold", color: "#15803d" }),
  navWidget("navigation.contextmenu", "pan_menu", "Actions sur le panier", 660, 196, 290, 120, {
    options: ["Continuer mes achats|@catalogue", "Retour à l’accueil|@accueil", "Documentation BERKIOS|https://docs.berkios.online"],
    style: S({ ...NAV_STYLE, background: "#eff6ff", borderColor: "#93c5fd", fontWeight: "bold" }),
  }),
  button("pan_valider", "Valider la commande", 30, 490, 280, 56, "#16a34a", lines("quand clic", '  set "pan_msg" "✔ Commande validée, merci !"'), { style: S({ color: "#ffffff", background: "#16a34a", fontWeight: "bold", align: "center", radius: 12, fontSize: 18 }) }),
  goTo("pan_suite", "Continuer mes achats", 330, 490, 260, 56, "#2563eb", "catalogue", 18),
];

// ═══ Aide ═══
const AIDE = [
  ["Onglets", "Haut de chaque interface", "Flèches ← → puis Entrée"], ["Fil d’Ariane", "Sous les onglets", "Visitez Catalogue → Produit → Panier"],
  ["◀ Précédent / Suivant ▶", "Sous les onglets", "Revenir en arrière puis avancer"], ["Barre latérale", "Catalogue et Aide", "Changer d’interface"],
  ["Pagination", "Catalogue", "Pages 1 à 4 : le tableau suit"], ["Menu contextuel", "Accueil, Produit, Panier", "Clic droit sur la zone bleue"],
];
const aide = [
  ...header("aid"),
  navWidget("layout.sidebar.navigation", "aid_lateral", "Navigation", 30, 122, 210, 330, { options: SIDE_OPTIONS }),
  make(tplTable, "aid_tableau", "Les 6 manières de naviguer", 260, 122, 690, 330, {
    style: S({ background: "#ffffff" }), binding: undefined, tableSearchable: false, tableSortable: false, tablePagination: false,
    tableColumns: ["Composant", "Où le voir", "À essayer"], tableRowsText: AIDE.map((r) => r.join("; ")).join("\n"),
  }),
  label("aid_note", "Dans l’application exportée (Flutter, site web), les mêmes composants sont générés : onglets et menus deviennent des liens, la pagination pilote le tableau.", 260, 470, 690, 50, { fontSize: 14, color: "#475569" }),
  goTo("aid_home", "← Retour à l’accueil", 260, 540, 260, 52, "#2563eb", "accueil"),
];

const iface = (id, name, widgets) => ({ id, name, kind: "page", canvas: { ...canvas }, layout: { mode: "absolute" }, widgets });
const interfaces = [iface("accueil", "Accueil", accueil), iface("catalogue", "Catalogue", catalogue), iface("produit", "Produit", produit), iface("panier", "Panier", panier), iface("aide", "Aide", aide)];
const project = {
  ...base, name: "Atelier de navigation", author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", primaryLanguage: "fr", availableLanguages: ["fr"],
  description: "Mini-boutique en 5 interfaces qui utilise les 7 composants Navigation & menus : onglets, barre latérale, fil d’Ariane, précédent/suivant, menu contextuel et pagination liée à un tableau.",
  canvas: { ...canvas }, mainInterfaceId: "accueil", activeInterfaceId: "accueil", interfaces, widgets: accueil,
  createdAt: "2026-11-22T00:00:00.000Z", updatedAt: "2026-11-22T00:00:00.000Z",
};
writeFileSync(outFile, JSON.stringify(project, null, 2) + "\n");
console.log(`écrit : ${path.relative(root, outFile)} (${interfaces.map((i) => `${i.name}: ${i.widgets.length}`).join(", ")})`);
