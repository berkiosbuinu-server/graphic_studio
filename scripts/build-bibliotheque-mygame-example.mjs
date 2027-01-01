// Génère examples/Library/mygame/06-dino-chrome.berkios.json : clone du jeu du dinosaure hors ligne de Chrome,
// écrit entièrement en BERKIOS CODE avec la bibliothèque « mygame » (embarquée dans le projet) et le composant « Canevas de jeu ».
// Usage : node scripts/build-bibliotheque-mygame-example.mjs   (depuis la racine du projet)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const mygame = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/mygame.bkl"), "utf8"));
const sp = JSON.parse(readFileSync(path.join(root, "scripts/dino-sprites.json"), "utf8"));
const [labelTpl] = base.interfaces[0].widgets;

const HEADER = "# BERKIOS CODE — clone du jeu du dinosaure de Chrome (bibliothèque : mygame)\n";
const q = (s) => JSON.stringify(s); // texte entre guillemets ; les motifs ne contiennent que . # /

const script = `${HEADER}
# ── Données : sprites (1 caractère = 1 pixel de 2×2 ; '/' sépare les lignes) ──
fonction preparer
  set "$s_st" ${q(sp.DINO_STAND)}
  set "$s_r1" ${q(sp.DINO_RUN1)}
  set "$s_r2" ${q(sp.DINO_RUN2)}
  set "$s_dead" ${q(sp.DINO_DEAD)}
  set "$s_d1" ${q(sp.DUCK1)}
  set "$s_d2" ${q(sp.DUCK2)}
  set "$s_cs" ${q(sp.CACTUS_S)}
  set "$s_cl" ${q(sp.CACTUS_L)}
  set "$s_p1" ${q(sp.PTERO1)}
  set "$s_p2" ${q(sp.PTERO2)}
  set "$s_cloud" ${q(sp.CLOUD)}
  set "$s_re" ${q(sp.RESTART)}
  set "$s_sol" ${q(sp.GROUND)}
  set "$sol" "79"
  set "$dx" "40"

# ── Nouvelle partie ──
fonction reinitialiser
  set "$score" "0"
  set "$lvlp" "0"
  set "$flash" "0"
  set "$lock" "0"
  set "$v" "7.2"
  set "$dy" "{$sol}"
  set "$vy" "0"
  set "$duck" "0"
  set "$drop" "0"
  set "$tic" "0"
  set "$gx" "0"
  set "$ax" "-1000"
  set "$aw" "0"
  set "$an" "1"
  set "$ak" "1"
  set "$ay" "91"
  set "$ah" "36"
  copier "$s_cs" "$as"
  set "$bx" "-1000"
  set "$bw" "0"
  set "$bn" "1"
  set "$bk" "1"
  set "$by" "91"
  set "$bh" "36"
  copier "$s_cs" "$bs"
  set "$delay" "300"
  set "$c1x" "120"
  set "$c1y" "30"
  set "$c2x" "400"
  set "$c2y" "55"
  set "$saut" "0"
  set "$nuit" "0"

# ── Un nouvel obstacle (cactus petit/grand en groupe de 1 à 3, ou ptérodactyle après 200 points) ──
fonction apparaitre
  jeu-hasard "$k" 1 100
  jeu-hasard "$q" 1 3
  evaluer "($k > 45) * ($k <= 85)" "$kl"
  evaluer "($k > 85) * ($score >= 200)" "$kp"
  evaluer "1 - $kl - $kp" "$ks"
  evaluer "$ks * $q + $kl * min($q;2) + $kp" "$nn"
  evaluer "$nn * ($ks * 18 + $kl * 26) + $kp * 46" "$nw"
  evaluer "$ks * 36 + $kl * 50 + $kp * 40" "$nh"
  evaluer "$ks * 91 + $kl * 77 + $kp * (44 + 26 * ($q - 1))" "$ny"
  evaluer "$ks + $kl * 2 + $kp * 3" "$nk"
  copier "$s_cs" "$ns"
  si "$kl" = 1 alors copier "$s_cl" "$ns"
  si "$kp" = 1 alors copier "$s_p1" "$ns"
  si "$rA" = 1 alors evaluer "$bx + $bw" "$ox"
  si "$rB" = 1 alors evaluer "$ax + $aw" "$ox"
  evaluer "(130 + 14 * $v) * (1 + $q / 6)" "$gap"
  evaluer "max(600 + $delay; $ox + $gap)" "$nx"
  si "$rA" = 1 alors copier "$nx" "$ax"
  si "$rA" = 1 alors copier "$nk" "$ak"
  si "$rA" = 1 alors copier "$nn" "$an"
  si "$rA" = 1 alors copier "$ns" "$as"
  si "$rA" = 1 alors copier "$nw" "$aw"
  si "$rA" = 1 alors copier "$nh" "$ah"
  si "$rA" = 1 alors copier "$ny" "$ay"
  si "$rB" = 1 alors copier "$nx" "$bx"
  si "$rB" = 1 alors copier "$nk" "$bk"
  si "$rB" = 1 alors copier "$nn" "$bn"
  si "$rB" = 1 alors copier "$ns" "$bs"
  si "$rB" = 1 alors copier "$nw" "$bw"
  si "$rB" = 1 alors copier "$nh" "$bh"
  si "$rB" = 1 alors copier "$ny" "$by"
  set "$delay" "0"

# ── Collisions : boîtes un peu plus petites que les dessins ──
fonction collisions
  evaluer "$dx + 8 - 4 * $duckg" "$hx"
  evaluer "$dy + 6 + 18 * $duckg" "$hy"
  evaluer "28 + 20 * $duckg" "$hw"
  evaluer "38 - 18 * $duckg" "$hh"
  evaluer "$ax + 4" "$aex"
  evaluer "$ay + 4" "$aey"
  evaluer "$aw - 8" "$aew"
  evaluer "$ah - 8" "$aeh"
  evaluer "$bx + 4" "$bex"
  evaluer "$by + 4" "$bey"
  evaluer "$bw - 8" "$bew"
  evaluer "$bh - 8" "$beh"
  jeu-collision "$hitA" "$hx" "$hy" "$hw" "$hh" "$aex" "$aey" "$aew" "$aeh"
  jeu-collision "$hitB" "$hx" "$hy" "$hw" "$hh" "$bex" "$bey" "$bew" "$beh"
  evaluer "(($hitA + $hitB) > 0) * $e1" "$mort"
  si "$mort" = 1 alors set "$etat" "2"
  si "$mort" = 1 alors set "$lock" "25"
  si "$mort" = 1 alors jeu-son-perdu
  si "$mort" = 1 alors jeu-record-sauver "dino-record" "$score" "$record"

# ── Dessin d'une image ──
fonction dessiner
  jeu-choisir "$bg" "$nuit" "#000000" "#f7f7f7"
  jeu-choisir "$fg" "$nuit" "#f7f7f7" "#535353"
  jeu-choisir "$gris" "$nuit" "#9a9a9a" "#757575"
  jeu-choisir "$nuage" "$nuit" "#4a4a4a" "#c8c8c8"
  jeu-image "$bg"
  jeu-sprite "$c1x" "$c1y" "$s_cloud" 2 "$nuage"
  jeu-sprite "$c2x" "$c2y" "$s_cloud" 2 "$nuage"
  evaluer "0 - $gx" "$g1"
  evaluer "600 - $gx" "$g2"
  jeu-sprite "$g1" 125 "$s_sol" 1 "$fg"
  jeu-sprite "$g2" 125 "$s_sol" 1 "$fg"
  si "$ak" = 3 alors choisir "$as" "$f" = "1" "{$s_p1}" "{$s_p2}"
  si "$bk" = 3 alors choisir "$bs" "$f" = "1" "{$s_p1}" "{$s_p2}"
  evaluer "$ax + $aw / $an" "$ax2"
  evaluer "$ax + 2 * $aw / $an" "$ax3"
  evaluer "$bx + $bw / $bn" "$bx2"
  evaluer "$bx + 2 * $bw / $bn" "$bx3"
  jeu-sprite "$ax" "$ay" "$as" 2 "$fg"
  si "$an" >= 2 alors jeu-sprite "$ax2" "$ay" "$as" 2 "$fg"
  si "$an" >= 3 alors jeu-sprite "$ax3" "$ay" "$as" 2 "$fg"
  jeu-sprite "$bx" "$by" "$bs" 2 "$fg"
  si "$bn" >= 2 alors jeu-sprite "$bx2" "$by" "$bs" 2 "$fg"
  si "$bn" >= 3 alors jeu-sprite "$bx3" "$by" "$bs" 2 "$fg"
  evaluer "$dy < $sol" "$air"
  choisir "$ds" "$f" = "1" "{$s_r2}" "{$s_r1}"
  si "$duckg" = 1 alors choisir "$ds" "$f" = "1" "{$s_d2}" "{$s_d1}"
  si "$air" = 1 alors copier "$s_st" "$ds"
  si "$etat" = 0 alors copier "$s_st" "$ds"
  si "$etat" = 2 alors copier "$s_dead" "$ds"
  evaluer "$dy + 18 * $duckg * ($etat != 2)" "$py"
  jeu-sprite "$dx" "$py" "$ds" 2 "$fg"
  jeu-score-texte "$st" "$score" 5
  jeu-score-texte "$ht" "$record" 5
  evaluer "1 - ($flash > 0) * (floor($flash / 6) % 2)" "$show"
  si "$show" = 1 alors jeu-texte 594 6 "{$st}" 14 "$fg" droite
  jeu-texte 524 6 "HI {$ht}" 14 "$gris" droite
  si "$etat" = 0 alors jeu-texte 300 62 "Espace ou ↑ pour jouer · ↓ pour se baisser" 12 "$gris" centre
  si "$etat" = 2 alors jeu-texte 300 38 "G A M E   O V E R" 14 "$fg" centre
  si "$etat" = 2 alors jeu-rect 281 60 38 34 "$fg"
  si "$etat" = 2 alors jeu-sprite 285 62 "$s_re" 2 "$bg"
  jeu-afficher

quand chargement
  jeu-canevas "jeu"
  preparer
  jeu-record-charger "dino-record" "$record"
  reinitialiser
  set "$etat" "0"
  set "$f" "0"
  set "$duckg" "0"
  set "$rA" "0"
  set "$rB" "0"
  set "$e1" "0"
  set "$pret" "1"
  dessiner

# ── Boucle de jeu : 50 images par seconde ──
toutes les 20 ms
  si "$pret" != "1" alors quitter
  evaluer "$saut * (($etat == 0) + ($etat == 2) * ($lock <= 0))" "$go"
  si "$go" = 1 alors reinitialiser
  si "$go" = 1 alors set "$etat" "1"
  si "$go" = 1 alors set "$saut" "1"
  evaluer "$etat == 1" "$e1"
  evaluer "$e1 * $saut * ($dy >= $sol)" "$j"
  si "$j" = 1 alors jeu-sauter "$dy" "$vy" "$sol" -12
  si "$j" = 1 alors jeu-son-saut
  evaluer "0.86 + 1.8 * $drop" "$g"
  si "$e1" = 1 alors jeu-gravite "$dy" "$vy" "$g"
  si "$e1" = 1 alors jeu-sol "$dy" "$vy" "$sol"
  evaluer "$drop * ($dy < $sol)" "$drop"
  evaluer "$duck * ($dy >= $sol)" "$duckg"
  si "$e1" = 1 alors evaluer "min($v + 0.0012; 15.6)" "$v"
  si "$e1" = 1 alors evaluer "$score + $v * 0.025" "$score"
  evaluer "floor($score / 100)" "$lvl"
  evaluer "$e1 * ($lvl > $lvlp)" "$m"
  si "$m" = 1 alors jeu-son-point
  si "$m" = 1 alors set "$flash" "36"
  copier "$lvl" "$lvlp"
  si "$flash" > 0 alors decrementer "$flash" 1
  evaluer "floor($score / 700) % 2" "$nuit"
  si "$e1" = 1 alors jeu-defiler "$gx" "$v" 600
  si "$e1" = 1 alors evaluer "$c1x - 0.8" "$c1x"
  si "$e1" = 1 alors evaluer "$c2x - 0.55" "$c2x"
  evaluer "($c1x < -50) * $e1" "$w1"
  evaluer "($c2x < -50) * $e1" "$w2"
  si "$w1" = 1 alors jeu-hasard "$c1x" 620 760
  si "$w1" = 1 alors jeu-hasard "$c1y" 15 70
  si "$w2" = 1 alors jeu-hasard "$c2x" 620 760
  si "$w2" = 1 alors jeu-hasard "$c2y" 15 70
  si "$e1" = 1 alors evaluer "$ax - $v" "$ax"
  si "$e1" = 1 alors evaluer "$bx - $v" "$bx"
  evaluer "($ax + $aw < 0) * $e1" "$rA"
  evaluer "($bx + $bw < 0) * (1 - $rA) * $e1" "$rB"
  evaluer "$rA + $rB" "$r"
  si "$r" = 1 alors apparaitre
  collisions
  si "$lock" > 0 alors decrementer "$lock" 1
  si "$e1" = 1 alors incrementer "$tic" 1
  jeu-animer "$f" "$tic" 5
  set "$saut" "0"
  dessiner

# ── Clavier et souris ──
quand touche espace
  set "$saut" "1"

quand touche haut
  set "$saut" "1"

quand clic
  set "$saut" "1"

quand touche bas
  evaluer "$dy < $sol" "$air2"
  si "$air2" = 1 alors set "$drop" "1"
  si "$air2" = 0 alors set "$duck" "1"

quand touche-relachee bas
  set "$duck" "0"
  set "$drop" "0"
`;

const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const game = make(labelTpl, "jeu", "Canevas de jeu", 50, 90, 600, 150, {
  type: "gamecanvas", componentId: "content.game.canvas", catalogType: "content.game.canvas",
  style: { background: "#f7f7f7", borderWidth: 0, radius: 0 },
  script: { language: "fr", target: "jeu", source: script },
});
const widgets = [
  make(labelTpl, "titre", "Dino — clone du jeu hors ligne de Chrome", 50, 24, 600, 40, { style: { fontSize: 22, fontWeight: "bold", color: "#202124" } }),
  make(labelTpl, "aide", "Espace ou ↑ : sauter · ↓ : se baisser (en l'air : chute rapide) · clic : sauter. Écrit en BERKIOS CODE avec la bibliothèque MyGame.", 50, 256, 600, 60, { style: { fontSize: 14, color: "#5f6368" } }),
  game,
];
const canvas = { width: 700, height: 340, background: "#ffffff" };
const project = {
  ...base,
  name: "Dino (bibliothèque MyGame)",
  description: "Clone du jeu du dinosaure hors ligne de Chrome : sauts, cactus, ptérodactyles, vitesse croissante, score, record mémorisé et mode nuit, avec la bibliothèque BERKIOS CODE « mygame ».",
  author: "BERKIOS GRAPHIC — Formation",
  appVersion: "1.0.0",
  canvas,
  interfaces: [{ ...base.interfaces[0], name: "Dino", canvas, widgets }],
  widgets,
  libraries: [mygame],
  createdAt: "2026-10-25T00:00:00.000Z",
  updatedAt: "2026-10-25T00:00:00.000Z",
};
const out = path.join(root, "examples/Library/mygame/06-dino-chrome.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, out), `(${widgets.length} composants, bibliothèque ${mygame.id}@${mygame.version})`);
