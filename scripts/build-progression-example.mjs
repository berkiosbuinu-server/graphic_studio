// Génère examples/berkios-code/1.3/progression/atelier-progression.berkios.json — application de démonstration des 12 styles de barre de progression.
// Usage : node scripts/build-progression-example.mjs   (depuis la racine du projet)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "examples/berkios-code/1.3/progression/atelier-progression.berkios.json");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/chargement-bienvenue.berkios.json"), "utf8"));
const counter = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.3/evenements/01-compteur.berkios.json"), "utf8"));
const tplProgress = base.interfaces[0].widgets.find((w) => w.componentId === "layout.linearprogress");
const tplLabel = counter.interfaces[0].widgets.find((w) => w.type === "label");
const tplButton = counter.interfaces[0].widgets.find((w) => w.type === "button");

const W = 980, H = 740, BG = "#0f172a", CARD = "#1e293b";
const canvas = { width: W, height: H, background: BG };
const S = (e = {}) => ({ color: "#e2e8f0", background: "transparent", fontSize: 16, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...e });
const lines = (...l) => l.flat().join("\n");
const script = (id, source) => ({ language: "fr", target: id, source });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, style = {}, source = null) => make(tplLabel, id, text, x, y, w, h, { style: S(style), script: source ? script(id, source) : null });
const button = (id, text, x, y, w, h, bg, source, style = {}) => make(tplButton, id, text, x, y, w, h, { style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize: 18, ...style }), script: script(id, source) });
const STYLE_COMPONENT = { circular: "layout.circularprogress", gauge: "layout.gaugechart" };
const progress = (id, style, x, y, w, h, o = {}) => make(tplProgress, id, o.title ?? "", x, y, w, h, {
  componentId: STYLE_COMPONENT[style] ?? "layout.linearprogress", catalogType: undefined, script: null,
  progressStyle: style, progressValue: o.value ?? 0, progressIndeterminate: o.indeterminate === true, progressShowLabel: o.showLabel !== false,
  ...(o.count ? { progressCount: o.count } : {}), ...(o.color ? { progressColor: o.color } : {}), style: S({ align: "center", fontSize: o.fontSize ?? 15, fontWeight: "bold" }), min: 0, max: 100, step: 1,
});
const hidden = (w) => ({ ...w, visible: false });

// ── Barre de navigation commune ──
const PAGES = [["galerie", "Galerie", "🎨 Galerie"], ["chargements", "Chargements", "⏳ Chargements"], ["installation", "Installation", "📲 Installation"], ["minuteur", "Minuteur", "⏱ Minuteur"]];
const nav = (active) => PAGES.map(([id, name, text], i) => button(`nav_${active}_${id}`, text, 30 + i * 232, 14, 220, 44, id === active ? "#2563eb" : "#334155", lines("quand clic", `  aller "${name}"`), { fontSize: 17 }));
const title = (id, text, sub) => [
  label(`${id}_titre`, text, 30, 66, 700, 40, { fontSize: 28, fontWeight: "bold", color: "#f8fafc" }),
  label(`${id}_sous`, sub, 30, 104, 920, 22, { fontSize: 14, color: "#94a3b8" }),
];

// ── Les 12 styles ──
const STYLES = [
  ["linear", "Classique", 190, 28], ["striped", "Rayée animée", 190, 28], ["playstore", "Play Store (barre)", 190, 14], ["segments", "Segments", 190, 28],
  ["dots", "Points", 190, 28], ["steps", "Étapes", 200, 40], ["battery", "Batterie", 130, 46], ["circular", "Anneau", 96, 96],
  ["snake", "Serpent Play Store", 96, 96], ["clock", "Horloge", 100, 100], ["gauge", "Jauge", 130, 80], ["wave", "Vague", 96, 96],
];
const cardsFor = (prefix, indeterminate) => STYLES.flatMap(([style, name, w, h], i) => {
  const col = i % 4, row = Math.floor(i / 4);
  const cx = 30 + col * 233, cy = 136 + row * 178, cw = 220, ch = 166;
  const round = ["circular", "snake", "clock", "gauge", "wave"].includes(style);
  const px = cx + Math.round((cw - w) / 2), py = round ? cy + 38 + Math.round((100 - h) / 2) : cy + 62 + Math.round((60 - h) / 2);
  return [
    label(`${prefix}_card_${style}`, "", cx, cy, cw, ch, { background: CARD, radius: 14 }),
    label(`${prefix}_nom_${style}`, name, cx + 12, cy + 8, cw - 24, 24, { fontSize: 15, fontWeight: "bold", color: "#cbd5e1" }),
    progress(`${prefix}_${style}`, style, px, py, w, h, { value: indeterminate ? 0 : 35, indeterminate }),
  ];
});

// ═════════════════════ Interface 1 : Galerie (valeurs animées) ═════════════════════
const galerieCode = lines(
  "$v = 0", "$actif = 1", "$pas = 1", "$avant = \"\"",
  "",
  "# Une seule valeur $v (0–100) pilote les 12 barres : « set » met la barre à jour.",
  "fonction maj",
  ...STYLES.map(([style]) => `  set "g_${style}" "{$v}"`),
  "  set \"g_val\" \"Valeur : {$v} %\"",
  "",
  "fonction tic",
  "  si \"$actif\" = \"1\" alors progresser",
  "",
  "fonction progresser",
  "  calculer \"$v\" \"$v\" + \"$pas\"",
  "  si \"$v\" > 100 alors repartir",
  "  maj",
  "",
  "fonction repartir",
  "  set \"$v\" \"0\"",
  "",
  "fonction bascule",
  "  copier \"$actif\" \"$avant\"",
  "  si \"$avant\" = \"1\" alors mettre_pause",
  "  sauf-si \"$avant\" = \"1\" alors reprendre",
  "",
  "fonction mettre_pause",
  "  set \"$actif\" \"0\"",
  "  set \"g_play\" \"▶ Lecture\"",
  "",
  "fonction reprendre",
  "  set \"$actif\" \"1\"",
  "  set \"g_play\" \"⏸ Pause\"",
  "",
  "fonction plus_dix",
  "  increment \"$v\" 10",
  "  si \"$v\" > 100 alors limite_haute",
  "  maj",
  "",
  "fonction limite_haute",
  "  set \"$v\" \"100\"",
  "",
  "fonction moins_dix",
  "  decrement \"$v\" 10",
  "  si \"$v\" < 0 alors limite_basse",
  "  maj",
  "",
  "fonction limite_basse",
  "  set \"$v\" \"0\"",
  "",
  "fonction zero",
  "  set \"$v\" \"0\"",
  "  maj",
  "",
  "fonction vitesse",
  "  copier \"$pas\" \"$avant\"",
  "  si \"$avant\" = \"1\" alors vitesse_2",
  "  si \"$avant\" = \"2\" alors vitesse_4",
  "  si \"$avant\" = \"4\" alors vitesse_1",
  "",
  "fonction vitesse_1",
  "  set \"$pas\" \"1\"",
  "  set \"g_vit\" \"Vitesse ×1\"",
  "",
  "fonction vitesse_2",
  "  set \"$pas\" \"2\"",
  "  set \"g_vit\" \"Vitesse ×2\"",
  "",
  "fonction vitesse_4",
  "  set \"$pas\" \"4\"",
  "  set \"g_vit\" \"Vitesse ×4\"",
);
const galerie = [
  ...nav("galerie"),
  ...title("g", "Atelier de progression — 12 styles", "Une même valeur pilote toutes les barres. Le style se choisit dans les propriétés du composant (« Style de la barre »)."),
  ...cardsFor("g", false),
  button("g_play", "⏸ Pause", 30, 672, 150, 48, "#16a34a", lines("quand clic", "  bascule")),
  button("g_moins", "−10", 192, 672, 90, 48, "#475569", lines("quand clic", "  moins_dix")),
  button("g_plus", "+10", 294, 672, 90, 48, "#475569", lines("quand clic", "  plus_dix")),
  button("g_zero", "↺ 0", 396, 672, 90, 48, "#475569", lines("quand clic", "  zero")),
  button("g_vit", "Vitesse ×1", 498, 672, 170, 48, "#7c3aed", lines("quand clic", "  vitesse")),
  label("g_val", "Valeur : 0 %", 700, 676, 250, 40, { fontSize: 24, fontWeight: "bold", color: "#fbbf24", align: "right" }),
  label("g_init", "", 0, 0, 4, 4, { fontSize: 8 }, lines("quand chargement", "  zero", "", "toutes les 100 ms", "  tic")),
];

// ═════════════════════ Interface 2 : Chargements (mode indéterminé) ═════════════════════
const chargements = [
  ...nav("chargements"),
  ...title("c", "Chargements — mode indéterminé", "Quand la durée est inconnue, cochez « Indéterminée » : chaque style a sa propre animation d'attente (pas de pourcentage)."),
  ...cardsFor("c", true),
  label("c_note", "Playstore : la tête s'étire et la queue la rattrape • Serpent : l'arc grandit et rétrécit en tournant • Horloge : l'aiguille tourne • Jauge : l'aiguille balaye.", 30, 678, 920, 44, { fontSize: 14, color: "#94a3b8" }),
];

// ═════════════════════ Interface 3 : Installation façon Google Play Store ═════════════════════
const instCode = lines(
  "$phase = 0", "$ph = 0", "$n = 0", "$mo = 0", "$avant = \"\"",
  "",
  "fonction demarrer",
  "  set \"$phase\" \"0\"",
  "  set \"$n\" \"0\"",
  "  set \"in_steps\" \"0\"",
  "  hide \"in_ring_ind\"", "  hide \"in_bar_ind\"", "  hide \"in_ring_det\"", "  hide \"in_bar\"", "  hide \"in_wave\"",
  "  set \"in_statut\" \"Prêt à installer\"",
  "  set \"in_mo\" \"0 / 48 Mo\"",
  "  set \"in_btn\" \"Installer\"",
  "",
  "fonction action_bouton",
  "  copier \"$phase\" \"$avant\"",
  "  si \"$avant\" = \"0\" alors lancer",
  "  si \"$avant\" = \"5\" alors demarrer",
  "",
  "# Phase 1 : connexion (durée inconnue → anneau « serpent » et barre indéterminés)",
  "fonction lancer",
  "  set \"$phase\" \"1\"",
  "  set \"$n\" \"0\"",
  "  show \"in_ring_ind\"", "  show \"in_bar_ind\"",
  "  set \"in_statut\" \"Connexion à la boutique…\"",
  "  set \"in_btn\" \"Installation en cours…\"",
  "",
  "# On fige la phase au début du tic : une phase qui se termine ne laisse pas la suivante jouer dans le même tic.",
  "fonction tic",
  "  copier \"$phase\" \"$ph\"",
  "  si \"$ph\" = \"1\" alors p_connexion",
  "  si \"$ph\" = \"2\" alors p_telechargement",
  "  si \"$ph\" = \"3\" alors p_verification",
  "  si \"$ph\" = \"4\" alors p_installation",
  "",
  "fonction p_connexion",
  "  increment \"$n\" 1",
  "  si \"$n\" >= 12 alors vers_telechargement",
  "",
  "# Phase 2 : téléchargement (pourcentage connu → anneau et barre déterminés)",
  "fonction vers_telechargement",
  "  set \"$phase\" \"2\"",
  "  set \"$n\" \"0\"",
  "  hide \"in_ring_ind\"", "  hide \"in_bar_ind\"", "  show \"in_ring_det\"", "  show \"in_bar\"",
  "  set \"in_steps\" \"25\"",
  "  set \"in_statut\" \"Téléchargement…\"",
  "",
  "fonction p_telechargement",
  "  increment \"$n\" 2",
  "  si \"$n\" > 100 alors n_max",
  "  set \"in_ring_det\" \"{$n}\"",
  "  set \"in_bar\" \"{$n}\"",
  "  evaluer \"$n * 48 / 100\" \"$mo\"",
  "  set \"in_mo\" \"{$mo} / 48 Mo\"",
  "  si \"$n\" >= 100 alors vers_verification",
  "",
  "fonction n_max",
  "  set \"$n\" \"100\"",
  "",
  "# Phase 3 : vérification (indéterminée)",
  "fonction vers_verification",
  "  set \"$phase\" \"3\"",
  "  set \"$n\" \"0\"",
  "  hide \"in_ring_det\"", "  hide \"in_bar\"", "  show \"in_ring_ind\"", "  show \"in_bar_ind\"",
  "  set \"in_steps\" \"50\"",
  "  set \"in_statut\" \"Vérification du paquet…\"",
  "",
  "fonction p_verification",
  "  increment \"$n\" 1",
  "  si \"$n\" >= 15 alors vers_installation",
  "",
  "# Phase 4 : installation (vague qui se remplit)",
  "fonction vers_installation",
  "  set \"$phase\" \"4\"",
  "  set \"$n\" \"0\"",
  "  hide \"in_ring_ind\"", "  hide \"in_bar_ind\"", "  show \"in_wave\"", "  show \"in_bar\"",
  "  set \"in_steps\" \"75\"",
  "  set \"in_statut\" \"Installation…\"",
  "",
  "fonction p_installation",
  "  increment \"$n\" 4",
  "  si \"$n\" > 100 alors n_max",
  "  set \"in_wave\" \"{$n}\"",
  "  set \"in_bar\" \"{$n}\"",
  "  si \"$n\" >= 100 alors fini",
  "",
  "fonction fini",
  "  set \"$phase\" \"5\"",
  "  set \"in_steps\" \"100\"",
  "  set \"in_statut\" \"✅ Application installée\"",
  "  set \"in_btn\" \"Recommencer\"",
  "  bip 880 200",
);
const installation = [
  ...nav("installation"),
  ...title("in", "Installation d'une application", "Simulation façon Google Play Store : connexion → téléchargement → vérification → installation."),
  label("in_carte", "", 30, 140, 920, 540, { background: CARD, radius: 18 }),
  label("in_icone", "🎮", 60, 166, 110, 110, { fontSize: 72, align: "center", background: "#334155", radius: 24 }),
  label("in_nom", "Super Jeu Aventure", 190, 170, 500, 44, { fontSize: 32, fontWeight: "bold", color: "#f8fafc" }),
  label("in_info", "48 Mo • 4,6 ★ • 10 M+ téléchargements", 190, 218, 600, 28, { fontSize: 16, color: "#94a3b8" }),
  label("in_statut", "Prêt à installer", 190, 252, 600, 30, { fontSize: 20, color: "#4ade80", fontWeight: "bold" }),
  button("in_btn", "Installer", 720, 190, 200, 56, "#16a34a", lines("quand clic", "  action_bouton"), { fontSize: 20 }),
  // Zone d'animation : anneau (gauche) + barre Play Store (droite). Les deux variantes (indéterminée / déterminée) sont superposées.
  progress("in_ring_ind", "snake", 90, 320, 150, 150, { indeterminate: true }),
  progress("in_ring_det", "snake", 90, 320, 150, 150, { value: 0 }),
  progress("in_wave", "wave", 90, 320, 150, 150, { value: 0 }),
  progress("in_bar_ind", "playstore", 290, 380, 600, 18, { indeterminate: true }),
  progress("in_bar", "playstore", 290, 380, 600, 18, { value: 0 }),
  label("in_mo", "0 / 48 Mo", 290, 410, 600, 30, { fontSize: 20, color: "#cbd5e1" }),
  progress("in_steps", "steps", 130, 520, 700, 50, { value: 0, count: 4, showLabel: false }),
  ...["Connexion", "Téléchargement", "Vérification", "Installation"].map((t, i) => label(`in_etape${i + 1}`, t, 60 + i * 215, 580, 200, 28, { fontSize: 15, color: "#94a3b8", align: "center" })),
  label("in_init", "", 0, 0, 4, 4, { fontSize: 8 }, lines("quand chargement", "  demarrer", "", "toutes les 100 ms", "  tic")),
].map((w) => (["in_ring_ind", "in_ring_det", "in_wave", "in_bar_ind", "in_bar"].includes(w.id) ? hidden(w) : w));

// ═════════════════════ Interface 4 : Minuteur à horloge ═════════════════════
const minCode = lines(
  "$total = 30", "$reste = 30", "$actif = 0", "$pct = 0", "$avant = \"\"",
  "",
  "fonction maj",
  "  evaluer \"($total - $reste) * 100 / $total\" \"$pct\"",
  "  set \"m_horloge\" \"{$pct}\"",
  "  set \"m_anneau\" \"{$pct}\"",
  "  set \"m_segments\" \"{$pct}\"",
  "  set \"m_reste\" \"{$reste} s\"",
  "",
  "fonction tic",
  "  si \"$actif\" = \"1\" alors decompte",
  "",
  "fonction decompte",
  "  decrement \"$reste\" 1",
  "  maj",
  "  si \"$reste\" <= 0 alors termine",
  "",
  "fonction termine",
  "  set \"$actif\" \"0\"",
  "  set \"m_play\" \"▶ Démarrer\"",
  "  set \"m_reste\" \"⏰ Terminé !\"",
  "  bip 880 300",
  "",
  "fonction bascule",
  "  copier \"$actif\" \"$avant\"",
  "  si \"$avant\" = \"1\" alors arreter_minuteur",
  "  sauf-si \"$avant\" = \"1\" alors relancer",
  "",
  "fonction arreter_minuteur",
  "  set \"$actif\" \"0\"",
  "  set \"m_play\" \"▶ Démarrer\"",
  "",
  "fonction relancer",
  "  si \"$reste\" <= 0 alors rearmer",
  "  set \"$actif\" \"1\"",
  "  set \"m_play\" \"⏸ Pause\"",
  "",
  "fonction rearmer",
  "  copier \"$total\" \"$reste\"",
  "  maj",
  "",
  "fonction preset a",
  "  set \"$total\" \"{$a}\"",
  "  copier \"$total\" \"$reste\"",
  "  set \"$actif\" \"0\"",
  "  set \"m_play\" \"▶ Démarrer\"",
  "  maj",
  "",
  "fonction raz",
  "  copier \"$total\" \"$reste\"",
  "  set \"$actif\" \"0\"",
  "  set \"m_play\" \"▶ Démarrer\"",
  "  maj",
);
const minuteur = [
  ...nav("minuteur"),
  ...title("m", "Minuteur", "Le décompte pilote une horloge (aiguille + secteur), un anneau et une rangée de segments."),
  label("m_carte", "", 30, 140, 920, 540, { background: CARD, radius: 18 }),
  progress("m_horloge", "clock", 70, 170, 330, 330, { value: 0, showLabel: false }),
  label("m_reste", "30 s", 70, 510, 330, 60, { fontSize: 44, fontWeight: "bold", color: "#f8fafc", align: "center" }),
  progress("m_anneau", "circular", 470, 170, 170, 170, { value: 0, color: "#f59e0b" }),
  progress("m_segments", "segments", 470, 380, 440, 36, { value: 0, count: 20, color: "#22c55e" }),
  button("m_play", "▶ Démarrer", 470, 450, 200, 56, "#16a34a", lines("quand clic", "  bascule"), { fontSize: 20 }),
  button("m_raz", "↺ Remettre à zéro", 690, 450, 220, 56, "#475569", lines("quand clic", "  raz"), { fontSize: 18 }),
  button("m_p10", "10 s", 470, 530, 130, 48, "#334155", lines("quand clic", "  preset 10")),
  button("m_p30", "30 s", 615, 530, 130, 48, "#334155", lines("quand clic", "  preset 30")),
  button("m_p60", "60 s", 760, 530, 130, 48, "#334155", lines("quand clic", "  preset 60")),
  label("m_init", "", 0, 0, 4, 4, { fontSize: 8 }, lines("quand chargement", "  raz", "", "toutes les 1000 ms", "  tic")),
];

const iface = (id, name, widgets, code) => ({ id, name, kind: "page", canvas: { ...canvas }, layout: { mode: "absolute" }, widgets, ...(code ? { script: { language: "fr", source: code } } : {}) });
const interfaces = [iface("galerie", "Galerie", galerie, galerieCode), iface("chargements", "Chargements", chargements), iface("installation", "Installation", installation, instCode), iface("minuteur", "Minuteur", minuteur, minCode)];
const project = {
  ...base, name: "Atelier de progression", author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", primaryLanguage: "fr", availableLanguages: ["fr"],
  description: "Démonstration des 12 styles de barre de progression : horloge, serpent Play Store, anneau, jauge, vague, batterie, segments, points, étapes… Galerie animée, chargements indéterminés, installation façon Play Store et minuteur à horloge.",
  canvas: { ...canvas }, mainInterfaceId: "galerie", activeInterfaceId: "galerie", interfaces, widgets: galerie,
  createdAt: "2026-11-22T00:00:00.000Z", updatedAt: "2026-11-22T00:00:00.000Z",
};
writeFileSync(outFile, JSON.stringify(project, null, 2) + "\n");
console.log(`écrit : ${path.relative(root, outFile)} (${interfaces.map((i) => `${i.name}: ${i.widgets.length}`).join(", ")})`);
