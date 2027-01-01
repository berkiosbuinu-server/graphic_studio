// Génère examples/berkios-code/1.3/education/alphabetisation-syllabique.berkios.json
// Application d'alphabétisation (méthode syllabique) : alphabet, syllabes, mots, écriture, dictée, jeux.
// Usage : node scripts/build-alphabetisation-example.mjs   (depuis la racine du projet)
// Le contenu pédagogique (consonnes, voyelles, mots) est défini en haut de ce fichier : modifiez-le puis régénérez.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "examples/berkios-code/1.3/education/alphabetisation-syllabique.berkios.json");
const base = JSON.parse(readFileSync(path.join(root, "examples/visuel/1.3/evenements/01-compteur.berkios.json"), "utf8"));
const tplLabel = base.interfaces[0].widgets.find((w) => w.type === "label");
const tplButton = base.interfaces[0].widgets.find((w) => w.type === "button");
const tplInput = base.interfaces[0].widgets.find((w) => w.type === "input");

// ───────────────────────────── Contenu pédagogique ─────────────────────────────
// Syllabes régulières « consonne + voyelle ». Les sons c/g (doux ou durs), qu, gu, ou, on, an… sont des leçons suivantes.
const CONSONNES = ["b", "d", "f", "j", "k", "l", "m", "n", "p", "r", "s", "t", "v", "z", "ch"];
const VOYELLES = ["a", "é", "i", "o", "u"];
// Mots lisibles avec ces seules syllabes : [mot, découpage, image].
const MOTS = [
  ["papa", "pa-pa", "👨"], ["bébé", "bé-bé", "👶"], ["dodo", "do-do", "😴"], ["lama", "la-ma", "🦙"],
  ["ami", "a-mi", "🤝"], ["épi", "é-pi", "🌽"], ["vélo", "vé-lo", "🚲"], ["moto", "mo-to", "🏍️"],
  ["sofa", "so-fa", "🛋️"], ["kilo", "ki-lo", "⚖️"], ["judo", "ju-do", "🥋"], ["zéro", "zé-ro", "0️⃣"],
  ["zébu", "zé-bu", "🐂"], ["rami", "ra-mi", "🃏"], ["vidéo", "vi-dé-o", "🎬"], ["lavabo", "la-va-bo", "🚰"],
  ["koala", "ko-a-la", "🐨"], ["karaté", "ka-ra-té", "🥋"],
];
// Lettres : [lettre, nom prononcé]
const ALPHABET = [
  ["a", "a"], ["b", "bé"], ["c", "cé"], ["d", "dé"], ["e", "eu"], ["f", "èf"], ["g", "gé"], ["h", "hache"], ["i", "i"],
  ["j", "ji"], ["k", "ka"], ["l", "èl"], ["m", "èm"], ["n", "èn"], ["o", "o"], ["p", "pé"], ["q", "ku"], ["r", "èr"],
  ["s", "ès"], ["t", "té"], ["u", "u"], ["v", "vé"], ["w", "double vé"], ["x", "ix"], ["y", "i grec"], ["z", "zède"],
];
const VOYELLES_ALPHA = new Set(["a", "e", "i", "o", "u", "y"]);
const SYLLABES = CONSONNES.flatMap((c) => VOYELLES.map((v) => c + v));
// Modèles à copier pour l'écriture : voyelles, puis quelques lignes de syllabes, puis des mots.
const MODELES = ["a", "e", "i", "o", "u", ...["b", "m", "l", "p", "t"].flatMap((c) => VOYELLES.map((v) => c + v)), "papa", "bébé", "vélo", "moto", "lama"];
// Dictée : syllabes (quelques lignes) + mots.
const DICTEE = [...VOYELLES, ...["b", "m", "l", "p", "t", "d"].flatMap((c) => VOYELLES.map((v) => c + v)), ...MOTS.map((m) => m[0])];

// ───────────────────────────── Fabrique de composants ─────────────────────────────
const W = 960, H = 640;
const canvas = { width: W, height: H, background: "#fff8e7" };
const S = (extra = {}) => ({ color: "#1e293b", background: "transparent", fontSize: 20, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...extra });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const script = (id, source) => ({ language: "fr", target: id, source });
const lines = (...l) => l.flat().join("\n");

const label = (id, text, x, y, w, h, style = {}, source = null) =>
  make(tplLabel, id, text, x, y, w, h, { style: S(style), script: source ? script(id, source) : null });
const button = (id, text, x, y, w, h, bg, source, style = {}) =>
  make(tplButton, id, text, x, y, w, h, { style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 16, fontSize: 22, ...style }), script: script(id, source) });
const input = (id, text, x, y, w, h, style = {}, source = null) =>
  make(tplInput, id, text, x, y, w, h, { style: S({ background: "#ffffff", color: "#1e293b", radius: 14, borderColor: "#94a3b8", borderWidth: 2, fontSize: 40, align: "center", ...style }), inputKind: "text", validation: {}, value: "", defaultValue: "", script: source ? script(id, source) : null });
const signaturePad = (id, text, x, y, w, h) => ({
  ...make(tplLabel, id, text, x, y, w, h, { style: S({ background: "#ffffff", color: "#475569", radius: 16, borderColor: "#7c3aed", borderWidth: 3, fontSize: 16 }), script: null }),
  type: "panel", componentId: "input.signaturepad", catalogType: "Capture de signature numérique (SignaturePad)",
});

/** Bandeau de titre commun : fond coloré, bouton Accueil, titre, étoiles. */
function header(prefix, title, color, withHome = true) {
  const widgets = [
    label(`${prefix}_bandeau`, "", 0, 0, W, 84, { background: color }),
    label(`${prefix}_titre`, title, 190, 10, 580, 64, { color: "#ffffff", fontSize: 38, fontWeight: "bold", align: "center" }),
    label(`${prefix}_etoiles`, "⭐ 0", 780, 10, 160, 64, { color: "#fde68a", fontSize: 32, fontWeight: "bold", align: "right" }),
  ];
  if (withHome) widgets.splice(1, 0, button(`${prefix}_accueil`, "🏠 Accueil", 20, 14, 150, 56, "#ffffff", lines("quand clic", "  aller \"accueil\""), { color: "#1e293b", fontSize: 20 }));
  return widgets;
}
/** Charge le nombre d'étoiles (mémorisé) dans le libellé du bandeau. */
const loadStars = (prefix) => lines("  lire \"etoiles\" \"$e\" \"0\"", `  set "${prefix}_etoiles" "⭐ {$e}"`);
/** Composant invisible qui exécute le code de chargement de l'interface. */
const initWidget = (prefix, body) => label(`${prefix}_init`, "", 0, 0, 4, 4, { fontSize: 8 }, lines("quand chargement", loadStars(prefix), body));
/** Fonction commune : une étoile gagnée (mémorisée entre deux lancements). */
const gagnerFn = (prefix) => lines(
  "fonction gagner",
  "  lire \"etoiles\" \"$e\" \"0\"",
  "  increment \"$e\" 1",
  "  stocker \"etoiles\" \"$e\"",
  `  set "${prefix}_etoiles" "⭐ {$e}"`,
);

const iface = (id, name, widgets, code) => ({
  id, name, kind: "page", canvas: { ...canvas }, layout: { mode: "absolute" }, widgets,
  ...(code ? { script: { language: "fr", source: code } } : {}),
});

// ───────────────────────────── 1. Accueil ─────────────────────────────
function accueil() {
  const card = (id, text, x, y, bg, target) => button(id, text, x, y, 210, 150, bg, lines("quand clic", `  aller "${target}"`), { fontSize: 26, radius: 24 });
  const w = [
    label("a_titre", "📚 Lire et écrire", 40, 24, 880, 80, { fontSize: 60, fontWeight: "bold", align: "center", color: "#9a3412" }),
    label("a_sous", "Apprends les lettres, les syllabes et les mots", 40, 106, 880, 40, { fontSize: 24, align: "center", color: "#475569" }),
    label("a_etoiles", "⭐ 0", 760, 26, 180, 50, { fontSize: 32, fontWeight: "bold", align: "right", color: "#b45309" }),
    card("a_alphabet", "🔤\nL'alphabet", 30, 170, "#2563eb", "alphabet"),
    card("a_syllabes", "🔊\nLes syllabes", 260, 170, "#dc2626", "syllabes"),
    card("a_mots", "📖\nLes mots", 490, 170, "#16a34a", "mots"),
    card("a_ecrire", "✏️\nÉcrire", 720, 170, "#9333ea", "ecrire"),
    card("a_dictee", "⌨️\nDictée", 145, 345, "#0d9488", "dictee"),
    card("a_jeu1", "🎧\nQuelle syllabe ?", 375, 345, "#ea580c", "jeu_syllabe"),
    card("a_jeu2", "🧩\nDans l'ordre", 605, 345, "#0891b2", "jeu_ordre"),
    button("a_raz", "↺ Remettre mes étoiles à zéro", 300, 540, 360, 52, "#e2e8f0", lines(
      "quand clic", "  confirmer \"Remettre les étoiles à zéro ?\" \"$ok\"", "  si \"$ok\" = \"true\" alors raz"), { color: "#334155", fontSize: 18, radius: 14 }),
    initWidget("a", ""),
  ];
  const code = lines(
    "fonction raz",
    "  oublier \"etoiles\"",
    "  set \"a_etoiles\" \"⭐ 0\"",
  );
  // Le libellé d'étoiles de l'accueil a un nom différent du modèle commun.
  w.find((x) => x.id === "a_init").script.source = lines("quand chargement", "  lire \"etoiles\" \"$e\" \"0\"", "  set \"a_etoiles\" \"⭐ {$e}\"");
  return iface("accueil", "Accueil", w, code);
}

// ───────────────────────────── 2. Alphabet ─────────────────────────────
function alphabet() {
  const w = [...header("l", "L'alphabet", "#2563eb")];
  w.push(label("l_grande", "A a", 24, 110, 300, 200, { fontSize: 120, fontWeight: "bold", align: "center", color: "#b91c1c", background: "#ffffff", radius: 24, borderColor: "#e2e8f0", borderWidth: 2 }));
  w.push(label("l_legende", "Touche une lettre pour l'écouter.", 24, 322, 300, 90, { fontSize: 20, align: "center", color: "#475569" }));
  ALPHABET.forEach(([lettre, nom], i) => {
    const col = i % 7, row = Math.floor(i / 7);
    const voy = VOYELLES_ALPHA.has(lettre);
    w.push(button(`l_${lettre}`, lettre.toUpperCase(), 350 + col * 83, 110 + row * 83, 78, 78,
      voy ? "#fee2e2" : "#dbeafe", lines(
        "quand clic",
        `  set "l_grande" "${lettre.toUpperCase()} ${lettre}"`,
        `  couleur "l_grande" "${voy ? "#b91c1c" : "#1d4ed8"}"`,
        `  set "l_legende" "La lettre ${lettre.toUpperCase()} se dit « ${nom} »."`,
        `  dire "${nom}"`),
      { color: voy ? "#b91c1c" : "#1d4ed8", fontSize: 34, radius: 14 }));
  });
  w.push(label("l_aide", "🔴 rouge : les voyelles     🔵 bleu : les consonnes", 24, 440, 912, 36, { fontSize: 20, align: "center", color: "#475569" }));
  w.push(button("l_reciter", "🔊 Réciter l'alphabet", 250, 490, 460, 70, "#2563eb", lines(
    "quand clic", `  dire "${ALPHABET.map((a) => a[1]).join(", ")}"`), { fontSize: 26 }));
  w.push(initWidget("l", ""));
  return iface("alphabet", "L'alphabet", w);
}

// ───────────────────────────── 3. Syllabes ─────────────────────────────
function syllabes() {
  const w = [...header("s", "Les syllabes", "#dc2626")];
  w.push(label("s_aide", "1. Choisis une consonne     2. Touche une syllabe", 24, 94, 912, 34, { fontSize: 20, align: "center", color: "#475569" }));
  CONSONNES.forEach((c, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    w.push(button(`t_${c}`, c, 24 + col * 84, 136 + row * 72, 78, 66, "#dbeafe", lines("quand clic", `  choisir_consonne "${c}"`), { color: "#1e3a8a", fontSize: 34, radius: 14 }));
  });
  // Grande syllabe : consonne en bleu, voyelle en rouge.
  w.push(label("s_gc", "b", 24, 360, 215, 170, { fontSize: 120, fontWeight: "bold", align: "right", color: "#1d4ed8" }));
  w.push(label("s_gv", "", 239, 360, 215, 170, { fontSize: 120, fontWeight: "bold", align: "left", color: "#dc2626" }));
  w.push(label("s_cadre", "", 24, 350, 430, 190, { background: "transparent", radius: 24, borderColor: "#e2e8f0", borderWidth: 2 }));
  VOYELLES.forEach((v, i) => {
    w.push(button(`s_l${i + 1}`, `ba`, 484, 136 + i * 74, 452, 66, "#ffffff", lines(
      "quand clic", `  set "s_gc" "{$cons}"`, `  set "s_gv" "${v}"`, `  dire "{$cons}${v}"`),
    { color: "#1e293b", fontSize: 40, radius: 16, borderColor: "#cbd5e1", borderWidth: 2 }));
  });
  w.push(button("s_ligne", "🔊 Lire la ligne", 484, 516, 218, 60, "#dc2626", lines(
    "quand clic", `  dire "{$cons}a, {$cons}é, {$cons}i, {$cons}o, {$cons}u"`), { fontSize: 20 }));
  w.push(button("s_hasard", "🎲 Au hasard", 718, 516, 218, 60, "#f59e0b", lines(
    "quand clic",
    "  aleatoire \"$n\" 1 5",
    "  liste-element \"$voy\" \"$n\" \"$v\"",
    "  set \"s_gc\" \"{$cons}\"",
    "  set \"s_gv\" \"{$v}\"",
    "  dire \"{$cons}{$v}\""), { fontSize: 20 }));
  w.push(initWidget("s", "  choisir_consonne \"b\""));
  const code = lines(
    "$cons = \"b\"",
    `$voy = "${VOYELLES.join(",")}"`,
    "",
    "fonction choisir_consonne c",
    "  set \"$cons\" \"{$c}\"",
    // La cible de « couleur » n'est pas interpolée : une ligne explicite par consonne.
    ...CONSONNES.map((k) => `  couleur "t_${k}" "#dbeafe" fond`),
    ...CONSONNES.map((k) => `  si "$c" = "${k}" alors couleur "t_${k}" "#fbbf24" fond`),
    ...VOYELLES.map((v, i) => `  set "s_l${i + 1}" "{$c}${v}"`),
    "  set \"s_gc\" \"{$c}\"",
    "  set \"s_gv\" \"\"",
  );
  return iface("syllabes", "Les syllabes", w, code);
}

// ───────────────────────────── 4. Mots ─────────────────────────────
function mots() {
  const w = [...header("m", "Les mots", "#16a34a")];
  w.push(label("m_compteur", "Mot 1 sur " + MOTS.length, 24, 96, 912, 34, { fontSize: 20, align: "center", color: "#475569" }));
  w.push(label("m_image", "👨", 330, 130, 300, 130, { fontSize: 100, align: "center" }));
  ["#1d4ed8", "#dc2626", "#15803d"].forEach((color, i) => {
    w.push(button(`m_y${i + 1}`, "", 180 + i * 200, 270, 190, 130, "#ffffff", lines(
      "quand clic", `  dire "{m_y${i + 1}}"`), { color, fontSize: 72, radius: 20, borderColor: color, borderWidth: 3 }));
  });
  w.push(label("m_mot", "papa", 180, 410, 600, 100, { fontSize: 84, fontWeight: "bold", align: "center", color: "#1e293b" }));
  w.push(button("m_prec", "⬅ Précédent", 24, 540, 210, 64, "#64748b", lines("quand clic", "  precedent"), { fontSize: 22 }));
  w.push(button("m_ecouter", "🔊 Écouter", 254, 540, 210, 64, "#16a34a", lines("quand clic", "  dire \"{m_mot}\""), { fontSize: 22 }));
  w.push(button("m_pas", "🐢 Syllabe par syllabe", 484, 540, 250, 64, "#f59e0b", lines(
    "quand clic", "  dire \"{m_y1}\"", "  dire \"{m_y2}\"", "  dire \"{m_y3}\"", "  dire \"{m_mot}\""), { fontSize: 20 }));
  w.push(button("m_suiv", "Suivant ➡", 754, 540, 182, 64, "#64748b", lines("quand clic", "  suivant"), { fontSize: 22 }));
  w.push(initWidget("m", "  afficher_mot"));
  const n = MOTS.length;
  const code = lines(
    `$mots = "${MOTS.map((m) => m[0]).join(",")}"`,
    `$decoupe = "${MOTS.map((m) => m[1]).join(",")}"`,
    `$images = "${MOTS.map((m) => m[2]).join(",")}"`,
    "$i = 1",
    "",
    "fonction afficher_mot",
    "  liste-element \"$mots\" \"$i\" \"$m\"",
    "  liste-element \"$decoupe\" \"$i\" \"$d\"",
    "  liste-element \"$images\" \"$i\" \"$e\"",
    "  partie \"$d\" \"-\" 1 \"$p1\"",
    "  partie \"$d\" \"-\" 2 \"$p2\"",
    "  partie \"$d\" \"-\" 3 \"$p3\"",
    "  set \"m_image\" \"{$e}\"",
    "  set \"m_mot\" \"{$m}\"",
    `  set "m_compteur" "Mot {$i} sur ${n}"`,
    "  set \"m_y1\" \"{$p1}\"",
    "  set \"m_y2\" \"{$p2}\"",
    "  set \"m_y3\" \"{$p3}\"",
    "  show \"m_y1\"",
    "  show \"m_y2\"",
    "  show \"m_y3\"",
    "  si \"$p3\" = \"\" alors hide \"m_y3\"",
    "  si \"$p3\" = \"\" alors placer \"m_y1\" 280 270",
    "  si \"$p3\" = \"\" alors placer \"m_y2\" 490 270",
    "  sauf-si \"$p3\" = \"\" alors placer \"m_y1\" 180 270",
    "  sauf-si \"$p3\" = \"\" alors placer \"m_y2\" 380 270",
    "  sauf-si \"$p3\" = \"\" alors placer \"m_y3\" 580 270",
    "",
    "fonction suivant",
    "  increment \"$i\" 1",
    `  si "$i" > ${n} alors set "$i" "1"`,
    "  afficher_mot",
    "",
    "fonction precedent",
    "  decrement \"$i\" 1",
    `  si "$i" < 1 alors set "$i" "${n}"`,
    "  afficher_mot",
  );
  return iface("mots", "Les mots", w, code);
}

// ───────────────────────────── 5. Écrire (tracé libre) ─────────────────────────────
function ecrire() {
  const w = [...header("e", "Écrire", "#9333ea")];
  w.push(label("e_consigne", "Regarde le modèle, puis écris-le dans le cadre avec ton doigt ou la souris.", 24, 94, 912, 34, { fontSize: 20, align: "center", color: "#475569" }));
  w.push(label("e_modele", "a", 24, 136, 300, 300, { fontSize: 170, fontWeight: "bold", align: "center", color: "#7c3aed", background: "#ffffff", radius: 24, borderColor: "#e9d5ff", borderWidth: 3 }));
  w.push(signaturePad("e_pad", "Écris ici", 350, 136, 586, 300));
  w.push(label("e_compteur", "Modèle 1 sur " + MODELES.length, 24, 446, 300, 34, { fontSize: 18, align: "center", color: "#64748b" }));
  w.push(button("e_prec", "⬅ Précédent", 24, 500, 210, 64, "#64748b", lines("quand clic", "  precedent"), { fontSize: 22 }));
  w.push(button("e_ecouter", "🔊 Écouter", 254, 500, 210, 64, "#9333ea", lines("quand clic", "  dire \"{e_modele}\""), { fontSize: 22 }));
  w.push(button("e_ok", "✅ J'ai réussi", 484, 500, 250, 64, "#16a34a", lines("quand clic", "  bip 880 120", "  suivant"), { fontSize: 22 }));
  w.push(button("e_suiv", "Suivant ➡", 754, 500, 182, 64, "#64748b", lines("quand clic", "  suivant"), { fontSize: 22 }));
  w.push(initWidget("e", "  afficher_modele"));
  const n = MODELES.length;
  const code = lines(
    `$modeles = "${MODELES.join(",")}"`,
    "$i = 1",
    "",
    "fonction afficher_modele",
    "  liste-element \"$modeles\" \"$i\" \"$m\"",
    "  set \"e_modele\" \"{$m}\"",
    `  set "e_compteur" "Modèle {$i} sur ${n}"`,
    "",
    "fonction suivant",
    "  increment \"$i\" 1",
    `  si "$i" > ${n} alors set "$i" "1"`,
    "  afficher_modele",
    "",
    "fonction precedent",
    "  decrement \"$i\" 1",
    `  si "$i" < 1 alors set "$i" "${n}"`,
    "  afficher_modele",
  );
  return iface("ecrire", "Écrire", w, code);
}

// ───────────────────────────── 6. Dictée au clavier ─────────────────────────────
function dictee() {
  const w = [...header("d", "Dictée", "#0d9488")];
  w.push(label("d_consigne", "Écoute, puis écris ce que tu entends.", 24, 100, 912, 40, { fontSize: 26, align: "center", color: "#475569" }));
  w.push(button("d_ecouter", "🔊 Écouter", 330, 160, 300, 110, "#0d9488", lines("quand clic", "  dire \"{$attendu}\""), { fontSize: 40, radius: 28 }));
  w.push(input("d_reponse", "Écris ici", 230, 300, 500, 90, {}, lines("quand touche entree", "  verifier_reponse")));
  w.push(label("d_retour", "", 130, 400, 700, 50, { fontSize: 32, fontWeight: "bold", align: "center", color: "#475569" }));
  w.push(button("d_verifier", "✅ Vérifier", 130, 480, 230, 70, "#16a34a", lines("quand clic", "  verifier_reponse"), { fontSize: 26 }));
  w.push(button("d_voir", "👁 Voir la réponse", 380, 480, 270, 70, "#f59e0b", lines("quand clic", "  voir"), { fontSize: 22 }));
  w.push(button("d_autre", "⏭ Autre", 670, 480, 160, 70, "#64748b", lines("quand clic", "  nouvelle"), { fontSize: 24 }));
  w.push(initWidget("d", "  nouvelle"));
  const n = DICTEE.length;
  const code = lines(
    `$pool = "${DICTEE.join(",")}"`,
    "$attendu = \"\"",
    "",
    gagnerFn("d"),
    "",
    "fonction nouvelle",
    `  aleatoire "$k" 1 ${n}`,
    "  liste-element \"$pool\" \"$k\" \"$attendu\"",
    "  set \"d_reponse\" \"\"",
    "  set \"d_retour\" \"\"",
    "  focaliser \"d_reponse\"",
    "  dire \"{$attendu}\"",
    "",
    "fonction verifier_reponse",
    "  minuscules \"d_reponse\"",
    "  nettoyer \"d_reponse\"",
    "  set \"$bon\" \"non\"",
    "  si \"d_reponse\" = $attendu alors set \"$bon\" \"oui\"",
    "  si \"$bon\" = \"oui\" alors juste",
    "  sauf-si \"$bon\" = \"oui\" alors faux",
    "",
    "fonction juste",
    "  set \"d_retour\" \"✅ Bravo !\"",
    "  couleur \"d_retour\" \"#15803d\"",
    "  bip 880 150",
    "  gagner",
    "  attendre 1200 ms",
    "  nouvelle",
    "",
    "fonction faux",
    "  set \"d_retour\" \"❌ Essaie encore\"",
    "  couleur \"d_retour\" \"#b91c1c\"",
    "  bip 220 250",
    "  focaliser \"d_reponse\"",
    "",
    "fonction voir",
    "  set \"d_retour\" \"{$attendu}\"",
    "  couleur \"d_retour\" \"#b45309\"",
  );
  return iface("dictee", "Dictée", w, code);
}

// ───────────────────────────── 7. Jeu : quelle syllabe entends-tu ? ─────────────────────────────
function jeuSyllabe() {
  const w = [...header("j", "Quelle syllabe ?", "#ea580c")];
  w.push(label("j_consigne", "Écoute, puis touche la bonne syllabe.", 24, 100, 912, 40, { fontSize: 26, align: "center", color: "#475569" }));
  w.push(button("j_ecouter", "🔊 Écouter", 330, 156, 300, 100, "#ea580c", lines("quand clic", "  dire \"{$cible}\""), { fontSize: 38, radius: 28 }));
  [0, 1, 2].forEach((i) => w.push(button(`j_c${i + 1}`, "ba", 60 + i * 290, 290, 260, 150, "#ffffff", lines(
    "quand clic", `  repondre "{j_c${i + 1}}"`), { color: "#1e293b", fontSize: 72, radius: 28, borderColor: "#fdba74", borderWidth: 4 })));
  w.push(label("j_retour", "", 130, 460, 700, 50, { fontSize: 34, fontWeight: "bold", align: "center", color: "#475569" }));
  w.push(label("j_serie", "Série : 0", 24, 570, 300, 40, { fontSize: 24, color: "#475569" }));
  w.push(button("j_niveau", "🎯 Niveau : facile", 600, 560, 336, 56, "#64748b", lines("quand clic", "  changer_niveau"), { fontSize: 22 }));
  w.push(initWidget("j", "  nouvelle"));
  const code = lines(
    `$consonnes = "${CONSONNES.join(",")}"`,
    `$voyelles = "${VOYELLES.join(",")}"`,
    "$niveau = \"facile\"",
    "$serie = 0",
    "$cible = \"\"",
    "",
    gagnerFn("j"),
    "",
    "fonction tirer",
    "  set \"$m\" \"{$consonnes}\"",
    "  liste-melanger \"$m\"",
    "  set \"$w\" \"{$voyelles}\"",
    "  liste-melanger \"$w\"",
    "  liste-element \"$m\" 1 \"$c1\"",
    "  liste-element \"$m\" 2 \"$c2\"",
    "  liste-element \"$m\" 3 \"$c3\"",
    "  liste-element \"$w\" 1 \"$v1\"",
    "  liste-element \"$w\" 2 \"$v2\"",
    "  liste-element \"$w\" 3 \"$v3\"",
    "  si \"$niveau\" = \"difficile\" alors copier \"$c1\" \"$c2\"",
    "  si \"$niveau\" = \"difficile\" alors copier \"$c1\" \"$c3\"",
    "",
    "fonction nouvelle",
    "  tirer",
    "  set \"j_c1\" \"{$c1}{$v1}\"",
    "  set \"j_c2\" \"{$c2}{$v2}\"",
    "  set \"j_c3\" \"{$c3}{$v3}\"",
    "  set \"$liste\" \"{$c1}{$v1},{$c2}{$v2},{$c3}{$v3}\"",
    "  aleatoire \"$k\" 1 3",
    "  liste-element \"$liste\" \"$k\" \"$cible\"",
    "  set \"j_retour\" \"\"",
    "  dire \"{$cible}\"",
    "",
    "fonction repondre choix",
    "  set \"$bon\" \"non\"",
    "  si \"$choix\" = $cible alors set \"$bon\" \"oui\"",
    "  si \"$bon\" = \"oui\" alors bonne",
    "  sauf-si \"$bon\" = \"oui\" alors mauvaise",
    "",
    "fonction bonne",
    "  increment \"$serie\" 1",
    "  set \"j_serie\" \"Série : {$serie}\"",
    "  set \"j_retour\" \"✅ Bravo !\"",
    "  couleur \"j_retour\" \"#15803d\"",
    "  bip 880 150",
    "  gagner",
    "  attendre 1200 ms",
    "  nouvelle",
    "",
    "fonction mauvaise",
    "  set \"$serie\" \"0\"",
    "  set \"j_serie\" \"Série : 0\"",
    "  set \"j_retour\" \"❌ Écoute encore\"",
    "  couleur \"j_retour\" \"#b91c1c\"",
    "  bip 220 250",
    "  dire \"{$cible}\"",
    "",
    "fonction changer_niveau",
    "  si \"$niveau\" = \"facile\" alors set \"$suite\" \"difficile\"",
    "  si \"$niveau\" = \"difficile\" alors set \"$suite\" \"facile\"",
    "  set \"$niveau\" \"{$suite}\"",
    "  set \"j_niveau\" \"🎯 Niveau : {$niveau}\"",
    "  nouvelle",
  );
  return iface("jeu_syllabe", "Quelle syllabe ?", w, code);
}

// ───────────────────────────── 8. Jeu : remets les syllabes dans l'ordre ─────────────────────────────
function jeuOrdre() {
  const w = [...header("o", "Dans l'ordre", "#0891b2")];
  w.push(label("o_consigne", "Touche les syllabes dans l'ordre pour écrire le mot.", 24, 100, 912, 40, { fontSize: 26, align: "center", color: "#475569" }));
  w.push(label("o_image", "👨", 330, 144, 300, 130, { fontSize: 100, align: "center" }));
  w.push(label("o_construction", "", 180, 280, 600, 100, { fontSize: 84, fontWeight: "bold", align: "center", color: "#0891b2", background: "#ffffff", radius: 20, borderColor: "#a5f3fc", borderWidth: 3 }));
  [0, 1, 2].forEach((i) => w.push(button(`o_t${i + 1}`, "", 180 + i * 200, 400, 190, 110, "#ffffff", lines(
    "quand clic", `  ajouter "o_construction" "{o_t${i + 1}}"`, `  hide "o_t${i + 1}"`, "  verifier_mot"),
  { color: "#1e293b", fontSize: 60, radius: 20, borderColor: "#67e8f9", borderWidth: 4 })));
  w.push(label("o_retour", "", 130, 524, 700, 44, { fontSize: 30, fontWeight: "bold", align: "center", color: "#475569" }));
  w.push(button("o_ecouter", "🔊 Écouter le mot", 24, 576, 250, 56, "#0891b2", lines("quand clic", "  dire \"{$mot}\""), { fontSize: 20 }));
  w.push(button("o_reset", "🔄 Recommencer", 294, 576, 220, 56, "#f59e0b", lines("quand clic", "  recommencer"), { fontSize: 20 }));
  w.push(button("o_autre", "⏭ Autre mot", 534, 576, 190, 56, "#64748b", lines("quand clic", "  nouveau_mot"), { fontSize: 20 }));
  w.push(label("o_serie", "Série : 0", 744, 576, 192, 56, { fontSize: 22, align: "right", color: "#475569" }));
  w.push(initWidget("o", "  nouveau_mot"));
  const n = MOTS.length;
  const code = lines(
    `$mots = "${MOTS.map((m) => m[0]).join(",")}"`,
    `$decoupe = "${MOTS.map((m) => m[1]).join(",")}"`,
    `$images = "${MOTS.map((m) => m[2]).join(",")}"`,
    "$mot = \"\"",
    "$serie = 0",
    "",
    gagnerFn("o"),
    "",
    "fonction nouveau_mot",
    `  aleatoire "$k" 1 ${n}`,
    "  liste-element \"$mots\" \"$k\" \"$mot\"",
    "  liste-element \"$decoupe\" \"$k\" \"$d\"",
    "  liste-element \"$images\" \"$k\" \"$e\"",
    "  partie \"$d\" \"-\" 1 \"$p1\"",
    "  partie \"$d\" \"-\" 2 \"$p2\"",
    "  partie \"$d\" \"-\" 3 \"$p3\"",
    "  set \"$liste\" \"{$p1},{$p2}\"",
    "  sauf-si \"$p3\" = \"\" alors liste-ajouter \"$liste\" \"{$p3}\"",
    "  liste-melanger \"$liste\"",
    "  liste-element \"$liste\" 1 \"$a\"",
    "  liste-element \"$liste\" 2 \"$b\"",
    "  liste-element \"$liste\" 3 \"$c\"",
    "  set \"o_t1\" \"{$a}\"",
    "  set \"o_t2\" \"{$b}\"",
    "  set \"o_t3\" \"{$c}\"",
    "  set \"o_image\" \"{$e}\"",
    "  set \"o_retour\" \"\"",
    "  recommencer",
    "",
    "fonction recommencer",
    "  set \"o_construction\" \"\"",
    "  set \"o_retour\" \"\"",
    "  show \"o_t1\"",
    "  show \"o_t2\"",
    "  show \"o_t3\"",
    "  si \"o_t3\" = \"\" alors hide \"o_t3\"",
    "",
    "fonction verifier_mot",
    "  longueur \"o_construction\" \"$a\"",
    "  longueur \"$mot\" \"$b\"",
    "  si \"$a\" = $b alors terminer",
    "",
    "fonction terminer",
    "  set \"$bon\" \"non\"",
    "  si \"o_construction\" = $mot alors set \"$bon\" \"oui\"",
    "  si \"$bon\" = \"oui\" alors gagne",
    "  sauf-si \"$bon\" = \"oui\" alors rate",
    "",
    "fonction gagne",
    "  increment \"$serie\" 1",
    "  set \"o_serie\" \"Série : {$serie}\"",
    "  set \"o_retour\" \"✅ Bravo !\"",
    "  couleur \"o_retour\" \"#15803d\"",
    "  bip 880 150",
    "  gagner",
    "  dire \"{$mot}\"",
    "  attendre 1800 ms",
    "  nouveau_mot",
    "",
    "fonction rate",
    "  set \"$serie\" \"0\"",
    "  set \"o_serie\" \"Série : 0\"",
    "  set \"o_retour\" \"❌ Presque ! Essaie encore.\"",
    "  couleur \"o_retour\" \"#b91c1c\"",
    "  bip 220 250",
    "  attendre 900 ms",
    "  recommencer",
  );
  return iface("jeu_ordre", "Dans l'ordre", w, code);
}

// ───────────────────────────── Projet ─────────────────────────────
const interfaces = [accueil(), alphabet(), syllabes(), mots(), ecrire(), dictee(), jeuSyllabe(), jeuOrdre()];
// ───────────────────────────── Voix (catégorie « Audio ») ─────────────────────────────
// Chaque lecture est ralentie pour des apprenants (0,8) et précédée de « dire-arreter » : des touches rapides ne s'empilent pas.
// Une suite de « dire » consécutifs (lecture syllabe par syllabe) n'est interrompue qu'avant la première.
const VITESSE_VOIX = 0.8;
function polishSpeech(source) {
  const out = []; let prevSpeech = false;
  for (const line of source.split("\n")) {
    const m = /^(\s*)dire "(.*)"$/.exec(line);
    if (!m) { out.push(line); prevSpeech = false; continue; }
    if (!prevSpeech) out.push(`${m[1]}dire-arreter`);
    out.push(`${m[1]}dire "${m[2]}" "fr-FR" ${VITESSE_VOIX}`);
    prevSpeech = true;
  }
  return out.join("\n");
}
for (const it of interfaces) {
  if (it.script) it.script.source = polishSpeech(it.script.source);
  for (const w of it.widgets) if (w.script) w.script.source = polishSpeech(w.script.source);
}

const project = {
  ...base,
  name: "Lire et écrire — alphabétisation syllabique",
  description: "Application d'alphabétisation (méthode syllabique) : alphabet, syllabes consonne + voyelle, lecture de mots, écriture au doigt, dictée au clavier et deux jeux. La voix utilise la commande « dire » (catégorie Audio).",
  author: "BERKIOS GRAPHIC — Exemples",
  appVersion: "1.0.0",
  primaryLanguage: "fr",
  availableLanguages: ["fr"],
  canvas: { ...canvas },
  mainInterfaceId: "accueil",
  activeInterfaceId: "accueil",
  interfaces,
  widgets: interfaces[0].widgets,
  createdAt: "2026-11-12T00:00:00.000Z",
  updatedAt: "2026-11-12T00:00:00.000Z",
};
writeFileSync(outFile, JSON.stringify(project, null, 2) + "\n");
console.log(`écrit : ${path.relative(root, outFile)} (${interfaces.length} interfaces, ${interfaces.reduce((n, i) => n + i.widgets.length, 0)} composants)`);
