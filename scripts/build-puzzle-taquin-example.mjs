// Génère examples/berkios-code/1.3/jeux/puzzle-taquin.berkios.json — puzzle coulissant 4×4 (taquin).
// Usage : node scripts/build-puzzle-taquin-example.mjs   (depuis la racine du projet)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "examples/berkios-code/1.3/jeux/puzzle-taquin.berkios.json");
const base = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.3/evenements/01-compteur.berkios.json"), "utf8"));
const tplLabel = base.interfaces[0].widgets.find((w) => w.type === "label");
const tplButton = base.interfaces[0].widgets.find((w) => w.type === "button");

const N = 4, CELLS = N * N;
const TILE = 118, GAP = 8, BX = 40, BY = 104;
const W = 960, H = 660;
const canvas = { width: W, height: H, background: "#0f172a" };
const S = (e = {}) => ({ color: "#e2e8f0", background: "transparent", fontSize: 20, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...e });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const script = (id, source) => ({ language: "fr", target: id, source });
const lines = (...l) => l.flat().join("\n");
const label = (id, text, x, y, w, h, style = {}, source = null) => make(tplLabel, id, text, x, y, w, h, { style: S(style), script: source ? script(id, source) : null });
const button = (id, text, x, y, w, h, bg, source, style = {}) => make(tplButton, id, text, x, y, w, h, { style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 14, fontSize: 22, ...style }), script: script(id, source) });

// Voisins (orthogonaux) de chaque case 1..16 ; la table est une liste séparée par « | ».
const voisins = (i) => {
  const r = Math.floor((i - 1) / N), c = (i - 1) % N, v = [];
  if (r > 0) v.push(i - N); if (c > 0) v.push(i - 1); if (c < N - 1) v.push(i + 1); if (r < N - 1) v.push(i + N);
  return v.join(",");
};
const TABLE = Array.from({ length: CELLS }, (_, k) => voisins(k + 1)).join("|");
const SOLVED = [...Array.from({ length: CELLS - 1 }, (_, k) => k + 1), 0].join(",");
const range = Array.from({ length: CELLS }, (_, k) => k + 1);

const widgets = [
  label("p_titre", "🧩 Taquin", 40, 18, 500, 64, { fontSize: 44, fontWeight: "bold", color: "#f8fafc" }),
  label("p_aide", "Glisse les tuiles dans l'ordre 1 → 15. Clic, ou flèches du clavier.", 40, 70, 600, 28, { fontSize: 16, color: "#94a3b8" }),
  ...range.map((i) => {
    const r = Math.floor((i - 1) / N), c = (i - 1) % N;
    return button(`p_${i}`, String(i), BX + c * (TILE + GAP), BY + r * (TILE + GAP), TILE, TILE, "#2563eb", lines("quand clic", `  jouer ${i}`), { fontSize: 54, radius: 18 });
  }),
  label("p_coups", "Coups : 0", 620, 110, 310, 56, { fontSize: 34, fontWeight: "bold", color: "#f8fafc" }),
  label("p_temps", "⏱ 0 s", 620, 170, 310, 50, { fontSize: 30, color: "#cbd5e1" }),
  label("p_meilleur", "🏆 Meilleur : —", 620, 226, 310, 44, { fontSize: 24, color: "#fbbf24" }),
  label("p_message", "", 620, 290, 310, 100, { fontSize: 28, fontWeight: "bold", color: "#4ade80" }),
  button("p_nouvelle", "🔀 Nouvelle partie", 620, 410, 310, 64, "#16a34a", lines("quand clic", "  nouvelle_partie"), { fontSize: 24 }),
  button("p_recommencer", "↺ Recommencer", 620, 486, 310, 56, "#475569", lines("quand clic", "  recommencer_partie"), { fontSize: 20 }),
  button("p_raz", "Effacer le meilleur score", 620, 556, 310, 44, "#1e293b", lines("quand clic", "  oublier \"puzzle_meilleur\"", "  set \"p_meilleur\" \"🏆 Meilleur : —\""), { fontSize: 16, color: "#94a3b8" }),
  label("p_init", "", 0, 0, 4, 4, { fontSize: 8 }, lines(
    "quand chargement", "  demarrer",
    "",
    "toutes les 1000 ms", "  tic",
    "",
    "quand touche haut", "  fleche_haut",
    "",
    "quand touche bas", "  fleche_bas",
    "",
    "quand touche gauche", "  fleche_gauche",
    "",
    "quand touche droite", "  fleche_droite")),
];

const code = lines(
  `$table = "${TABLE}"`,
  `$resolu = "${SOLVED}"`,
  `$etat = "${SOLVED}"`,
  "$depart = \"\"",
  "$coups = 0",
  "$secondes = 0",
  "$actif = 0",
  "",
  "# ── Affichage : texte, visibilité et couleur (vert = bien placée) de chacune des 16 cases ──",
  "fonction dessiner",
  ...range.flatMap((i) => [
    `  liste-element "$etat" ${i} "$v"`,
    `  set "p_${i}" "{$v}"`,
    `  si "$v" = "0" alors hide "p_${i}"`,
    `  sauf-si "$v" = "0" alors show "p_${i}"`,
    `  couleur "p_${i}" "#2563eb" fond`,
    `  si "$v" = "${i}" alors couleur "p_${i}" "#16a34a" fond`,
  ]),
  "  set \"p_coups\" \"Coups : {$coups}\"",
  "",
  "# ── Échange de deux cases de la liste $etat (a, b) ──",
  "fonction echanger_cases a b",
  "  liste-element \"$etat\" \"$a\" \"$va\"",
  "  liste-element \"$etat\" \"$b\" \"$vb\"",
  "  liste-modifier \"$etat\" \"$a\" \"{$vb}\"",
  "  liste-modifier \"$etat\" \"$b\" \"{$va}\"",
  "",
  "# ── Un pas de mélange : la case vide échange avec un voisin au hasard (toujours résoluble) ──",
  "fonction pas_melange",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  partie \"$table\" \"|\" \"$e\" \"$nb\"",
  "  liste-taille \"$nb\" \"$n\"",
  "  aleatoire-intervalle \"$k\" 1 \"$n\"",
  "  liste-element \"$nb\" \"$k\" \"$j\"",
  "  echanger_cases \"$e\" \"$j\"",
  "",
  "fonction melanger",
  "  set \"$etat\" \"{$resolu}\"",
  "  repeter 200 pas_melange",
  "  liste-joindre \"$etat\" \",\" \"$s\"",
  "  si \"$s\" = $resolu alors melanger_encore",
  "",
  "fonction melanger_encore",
  "  repeter 50 pas_melange",
  "",
  "fonction nouvelle_partie",
  "  melanger",
  "  liste-joindre \"$etat\" \",\" \"$depart\"",
  "  recommencer_partie",
  "",
  "fonction recommencer_partie",
  "  set \"$etat\" \"{$depart}\"",
  "  set \"$coups\" \"0\"",
  "  set \"$secondes\" \"0\"",
  "  set \"$actif\" \"1\"",
  "  set \"p_message\" \"\"",
  "  set \"p_temps\" \"⏱ 0 s\"",
  "  dessiner",
  "",
  "fonction demarrer",
  "  lire \"puzzle_meilleur\" \"$m\" \"0\"",
  "  sauf-si \"$m\" = \"0\" alors set \"p_meilleur\" \"🏆 Meilleur : {$m} coups\"",
  "  nouvelle_partie",
  "",
  "fonction tic",
  "  si \"$actif\" = \"1\" alors increment \"$secondes\" 1",
  "  si \"$actif\" = \"1\" alors set \"p_temps\" \"⏱ {$secondes} s\"",
  "",
  "# ── Jouer la case i : elle glisse seulement si elle touche la case vide ──",
  "fonction jouer i",
  "  si \"$actif\" = \"1\" alors glisser_tuile \"$i\"",
  "",
  "fonction glisser_tuile i",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  partie \"$table\" \"|\" \"$e\" \"$nb\"",
  "  liste-contient \"$nb\" \"{$i}\" \"$ok\"",
  "  si \"$ok\" = \"true\" alors faire_glisser \"$i\" \"$e\"",
  "",
  "fonction faire_glisser i e",
  "  echanger_cases \"$i\" \"$e\"",
  "  increment \"$coups\" 1",
  "  dessiner",
  "  liste-joindre \"$etat\" \",\" \"$s\"",
  "  si \"$s\" = $resolu alors gagne",
  "",
  "fonction gagne",
  "  set \"$actif\" \"0\"",
  "  lire \"puzzle_meilleur\" \"$m\" \"0\"",
  "  si \"$m\" = \"0\" alors copier \"$coups\" \"$m\"",
  "  minimum \"$m\" \"$coups\" \"$m\"",
  "  stocker \"puzzle_meilleur\" \"$m\"",
  "  set \"p_meilleur\" \"🏆 Meilleur : {$m} coups\"",
  "  set \"p_message\" \"🎉 Bravo ! {$coups} coups en {$secondes} s\"",
  "  bip 880 200",
  "",
  "# ── Clavier : la flèche déplace la tuile vers la case vide ; « jouer » refuse les cases non voisines ──",
  "fonction fleche_haut",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  copier \"$e\" \"$i\"",
  `  increment "$i" ${N}`,
  "  jouer \"$i\"",
  "",
  "fonction fleche_bas",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  copier \"$e\" \"$i\"",
  `  decrement "$i" ${N}`,
  "  jouer \"$i\"",
  "",
  "fonction fleche_gauche",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  copier \"$e\" \"$i\"",
  "  increment \"$i\" 1",
  "  jouer \"$i\"",
  "",
  "fonction fleche_droite",
  "  liste-position \"$etat\" \"0\" \"$e\"",
  "  copier \"$e\" \"$i\"",
  "  decrement \"$i\" 1",
  "  jouer \"$i\"",
);

const iface = { id: "main", name: "Taquin", kind: "page", canvas: { ...canvas }, layout: { mode: "absolute" }, widgets, script: { language: "fr", source: code } };
const project = {
  ...base, name: "Taquin — puzzle coulissant", author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", primaryLanguage: "fr", availableLanguages: ["fr"],
  description: "Puzzle coulissant 4×4 : mélange toujours résoluble, compteur de coups et de temps, meilleur score mémorisé, flèches du clavier.",
  canvas: { ...canvas }, mainInterfaceId: "main", activeInterfaceId: "main", interfaces: [iface], widgets,
  createdAt: "2026-11-13T00:00:00.000Z", updatedAt: "2026-11-13T00:00:00.000Z",
};
writeFileSync(outFile, JSON.stringify(project, null, 2) + "\n");
console.log(`écrit : ${path.relative(root, outFile)} (${widgets.length} composants)`);
