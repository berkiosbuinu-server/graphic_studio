// Génère examples/Library/video/lecteur-video.berkios.json (lecteur vidéo complet, vidéo de démonstration intégrée).
// Usage : node scripts/build-lecteur-video-example.mjs   (depuis la racine du projet)
// L'exemple embarque la bibliothèque « video » : il s'ouvre sans rien installer.
// Régénérer la vidéo : voir examples/Library/video/README.md (ffmpeg, WebM VP8 + Opus, 8 s, ≈ 100 Ko).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "examples/Library/video");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/lecteur-audio-mp3.berkios.json"), "utf8"));
const lib = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/video.bkl"), "utf8"));
const demo = `data:video/webm;base64,${readFileSync(path.join(dir, "demo.webm")).toString("base64")}`;
const tpl = base.interfaces[0].widgets.find((w) => w.id === "titre");
const btnTpl = base.interfaces[0].widgets.find((w) => w.id === "btn_lecture");
const pickTpl = base.interfaces[0].widgets.find((w) => w.id === "choix_fichier");
const barTpl = base.interfaces[0].widgets.find((w) => w.id === "barre");

const S = (extra) => ({ color: "#e2e8f0", background: "transparent", fontSize: 18, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...extra });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const script = (id, source) => ({ language: "fr", target: id, source });
const label = (id, text, x, y, w, h, style, source) => make(tpl, id, text, x, y, w, h, { style: S(style), script: source ? script(id, source) : null });
const button = (id, text, x, y, w, h, bg, source) => make(btnTpl, id, text, x, y, w, h, { style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize: 16 }), script: script(id, "# BERKIOS CODE — bibliothèque « video »\nquand clic\n  " + source) });

const widgets = [
  label("titre", "🎬 Lecteur vidéo", 40, 14, 880, 52, { fontSize: 34, fontWeight: "bold", align: "center", color: "#f8fafc" }),
  {
    ...make(tpl, "lecteur", "Lecteur vidéo", 130, 74, 700, 394, { style: S({ background: "#000000", color: "#ffffff", radius: 12, fontSize: 14 }), script: null }),
    type: "video", componentId: "media.video.player", catalogType: "Lecteur vidéo",
    videoSrc: demo, videoControls: false, videoFit: "contain",
  },
  label("piste", "🎞 —", 130, 474, 700, 34, { fontSize: 22, fontWeight: "bold", color: "#fbbf24", align: "center" }),
  make(barTpl, "barre", "", 130, 514, 700, 24, { style: S({ color: "#f8fafc", fontSize: 14, fontWeight: "bold", align: "right" }) }),
  label("temps", "0:00 / 0:00", 130, 544, 260, 36, { fontSize: 24, fontWeight: "bold" }),
  label("etat", "Aucune vidéo", 400, 544, 210, 36, { fontSize: 20, align: "center" }),
  label("volume", "🔊 80 %", 620, 544, 210, 36, { fontSize: 20, align: "right" }),
  // Rafraîchissement 4 fois par seconde + démarrage : porté par le libellé « piste ».
  { ...label("rafraichir", "", 0, 0, 10, 10, {}, [
    "# BERKIOS CODE — rafraîchit l'affichage 4 fois par seconde (bibliothèque « video »).",
    "quand chargement",
    "  charger-video \"lecteur\"",
    "  volume-video 80",
    "",
    "toutes les 250 ms",
    "  temps-video \"temps\"",
    "  etat-video \"etat\"",
    "  progression-video \"barre\"",
    "  set \"piste\" \"🎞 {video.titre}\"",
    "  set \"volume\" \"🔊 {video.volume} %  ·  {video.vitesse}×\"",
    "",
    "quand touche espace",
    "  lecture-pause-video",
    "",
    "quand touche gauche",
    "  reculer-10s-video",
    "",
    "quand touche droite",
    "  avancer-10s-video",
  ].join("\n")), visible: true },
  button("b_debut", "⏮ Début", 130, 590, 90, 50, "#334155", "debut-video"),
  button("b_recul", "⏪ −10 s", 228, 590, 100, 50, "#334155", "reculer-10s-video"),
  button("b_lecture", "▶ / ⏸ Lecture (Espace)", 336, 590, 190, 50, "#16a34a", "lecture-pause-video"),
  button("b_avance", "+10 s ⏩", 534, 590, 100, 50, "#334155", "avancer-10s-video"),
  button("b_stop", "⏹ Arrêt", 642, 590, 90, 50, "#dc2626", "arreter-video"),
  button("b_muet", "🔇 Muet", 740, 590, 90, 50, "#475569", "muet-video"),
  button("b_vol_moins", "🔉 −", 130, 650, 94, 46, "#475569", "volume-moins-video"),
  button("b_vol_plus", "🔊 +", 230, 650, 94, 46, "#475569", "volume-plus-video"),
  button("b_lent", "🐢 Plus lent", 330, 650, 94, 46, "#7c3aed", "plus-lent-video"),
  button("b_rapide", "🐇 Plus vite", 430, 650, 94, 46, "#7c3aed", "plus-rapide-video"),
  button("b_normale", "1×", 530, 650, 94, 46, "#7c3aed", "vitesse-normale-video"),
  button("b_boucle", "🔁 Boucle", 630, 650, 94, 46, "#0ea5e9", "boucle-video basculer"),
  button("b_plein", "⛶ Plein écran", 730, 650, 100, 46, "#0ea5e9", "plein-ecran-video"),
  { ...make(pickTpl, "choix_fichier", "Ouvrir un fichier vidéo…", 130, 710, 350, 64, { style: S({ background: "#1e293b", fontSize: 15, radius: 10 }), script: script("choix_fichier", "# BERKIOS CODE — ouvre le fichier choisi (MP4, WebM, Ogg…) et le lance.\nquand changement\n  ouvrir-video \"choix_fichier\"") }) },
  button("b_demo", "🎞 Vidéo de démonstration", 490, 710, 340, 64, "#0f766e", "ouvrir-video \"lecteur\""),
  { ...make(tpl, "curseur", "", 130, 790, 700, 40, { style: S(), script: script("curseur", "# BERKIOS CODE — le curseur place la lecture en pourcentage de la durée.\nquand changement\n  aller-a-video \"{curseur}%\"") }), type: "slider", componentId: "", catalogType: "", min: 0, max: 100, step: 1 },
  label("aide", "Aller à (curseur) · Espace : lecture/pause · ← → : ∓10 s. Les boutons utilisent la bibliothèque « video » (ouvrir-video, lecture-pause-video, aller-a-video…), construite sur la commande intégrée « video ».", 130, 836, 700, 56, { fontSize: 14, color: "#94a3b8" }),
];

const canvas = { width: 960, height: 910, background: "#0f172a" };
const project = {
  ...base, name: "Lecteur vidéo", description: "Lecteur vidéo complet : fichier, adresse web ou vidéo intégrée ; lecture, sauts, volume, vitesse, boucle, plein écran — avec la bibliothèque « video ».",
  author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", canvas,
  interfaces: [{ ...base.interfaces[0], name: "Lecteur vidéo", canvas, widgets }], widgets, libraries: [lib],
  createdAt: "2026-11-08T00:00:00.000Z", updatedAt: "2026-11-08T00:00:00.000Z",
};
const out = path.join(dir, "lecteur-video.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, out), `(${widgets.length} composants, bibliothèque ${lib.id}@${lib.version}, ${(Buffer.byteLength(JSON.stringify(project)) / 1024).toFixed(0)} Ko)`);
