// Génère examples/berkios-code/1.3/dates/reservations-datepicker.berkios.json — application « Réservations & rendez-vous » qui utilise les 5 styles du sélecteur de date
// (déroulant, calendrier, bande de semaine, molettes, listes) et les pilote par le code (commandes dp-*).
// Usage : node scripts/build-datepicker-example.mjs   (depuis la racine du projet ; Node 22.18+ exécute directement le TypeScript)
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { parseProject } = await import(pathToFileURL(path.join(root, "studio/src/model/project.ts")).href);
const outFile = path.join(root, "examples/berkios-code/1.3/dates/reservations-datepicker.berkios.json");

const W = 1280, H = 830;
const canvas = { width: W, height: H, background: "#f3f5f9" };
const S = (e = {}) => ({ color: "#1d2433", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...e });
const lines = (...l) => l.flat().join("\n");
const script = (id, source) => (source ? { language: "fr", target: id, source } : null);
const widget = (type, id, text, x, y, width, height, style, source, extra = {}) => ({ id, name: id, type, text, x, y, width, height, visible: true, locked: false, style, script: script(id, source), ...extra });
const label = (id, text, x, y, w, h, style = {}) => widget("label", id, text, x, y, w, h, S(style));
const button = (id, text, x, y, w, h, bg, source, style = {}) => widget("button", id, text, x, y, w, h, S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 10, fontSize: 14, ...style }), source);
const card = (id, title, x, y, w, h) => [
  widget("panel", `${id}_fond`, "", x, y, w, h, S({ background: "#ffffff", radius: 14, borderWidth: 1, borderColor: "#e4e7ec" })),
  label(`${id}_titre`, title, x + 20, y + 10, w - 40, 26, { fontSize: 16, fontWeight: "bold" }),
];
const dp = (id, text, x, y, w, h, style, source, props) => widget("datepicker", id, text, x, y, w, h, S({ background: "#f9fafb", radius: 12, borderWidth: 1, borderColor: "#e4e7ec", ...style }), source, props);

const code = lines(
  "# ───────── Réservations & rendez-vous : les 5 styles du sélecteur de date, pilotés par le code ─────────",
  "# Chaque sélecteur est un composant ; le code lit sa valeur (dp-lire, dp-debut, dp-fin, dp-duree…) et le règle (dp-definir, dp-limites, dp-marquer…).",
  "",
  "fonction demarrer",
  "  # Jours complets du carnet de rendez-vous : repérés en orange et désactivés, à partir d'aujourd'hui.",
  "  aujourdhui \"$j1\"",
  "  ajouter-jours \"$j1\" 2",
  "  $j2 = \"{$j1}\"",
  "  ajouter-jours \"$j2\" 2",
  "  dp-marquer \"rdv\" \"{$j1}, {$j2}\" \"Complet\" orange",
  "  dp-dates-desactivees \"rdv\" \"{$j1}, {$j2}\"",
  "  maj_sejour",
  "  maj_livraison",
  "  maj_rdv",
  "  maj_naissance",
  "  lire_demo",
  "",
  "# ── 1. Séjour : calendrier intégré en mode plage ──",
  "fonction maj_sejour",
  "  dp-etat \"sejour\" \"$e\"",
  "  si \"$e\" = \"vide\" alors reinit_sejour",
  "  si \"$e\" = \"debut\" alors attente_depart",
  "  si \"$e\" = \"plage\" alors afficher_sejour",
  "",
  "fonction reinit_sejour",
  "  set \"r_periode\" \"Choisissez vos dates d'arrivée et de départ.\"",
  "  set \"r_nuits\" \"—\"",
  "  set \"r_total\" \"—\"",
  "",
  "fonction attente_depart",
  "  dp-debut \"sejour\" \"$a\" \"dddd d MMMM\"",
  "  set \"r_periode\" \"Arrivée le {$a} : choisissez maintenant le départ.\"",
  "  set \"r_nuits\" \"—\"",
  "  set \"r_total\" \"—\"",
  "",
  "fonction afficher_sejour",
  "  dp-debut \"sejour\" \"$a\" \"ddd d MMM\"",
  "  dp-fin \"sejour\" \"$b\" \"ddd d MMM yyyy\"",
  "  dp-duree \"sejour\" \"$n\" nuits",
  "  choisir \"$tarif\" \"{chambre}\" = \"Suite\" \"140\" \"85\"",
  "  produit \"$total\" \"$n\" \"$tarif\"",
  "  set \"r_periode\" \"Du {$a} au {$b}\"",
  "  set \"r_nuits\" \"{$n} nuit(s) × {$tarif} €\"",
  "  set \"r_total\" \"{$total}\"",
  "  monnaie \"r_total\" \"EUR\"",
  "  si \"$n\" = \"0\" alors une_nuit_minimum",
  "",
  "fonction une_nuit_minimum",
  "  set \"r_periode\" \"Choisissez deux jours différents : une nuit minimum.\"",
  "  set \"r_nuits\" \"—\"",
  "  set \"r_total\" \"—\"",
  "",
  "fonction reserver",
  "  dp-etat \"sejour\" \"$e\"",
  "  verifier \"$e\" = \"plage\" \"Choisissez d'abord vos dates (arrivée puis départ).\"",
  "  dp-duree \"sejour\" \"$n\" nuits",
  "  verifier \"$n\" > 0 \"Le séjour doit durer au moins une nuit.\"",
  "  dp-lire \"sejour\" \"$p\" \"d MMMM yyyy\"",
  "  message \"Séjour réservé : {$p} ({$n} nuits).\"",
  "  dp-effacer \"sejour\"",
  "  maj_sejour",
  "",
  "fonction trois_nuits",
  "  dp-plage \"sejour\" \"demain\" \"+4\"",
  "  maj_sejour",
  "",
  "# ── 2. Livraison : deux sélecteurs déroulants liés (la livraison ne peut pas précéder commande + 3 jours) ──",
  "fonction maj_livraison",
  "  dp-lire \"commande\" \"$d\"",
  "  verifier \"$d\" != \"\" \"Choisissez d'abord la date de commande.\"",
  "  ajouter-jours \"$d\" 3",
  "  dp-limites \"livraison\" \"{$d}\" \"\"",
  "  formater-date \"$d\" \"JJ/MM/AAAA\"",
  "  set \"l_info\" \"Livraison possible dès le {$d} (hors dimanche).\"",
  "  dp-rempli \"livraison\" \"$ok\"",
  "  si \"$ok\" = \"oui\" alors afficher_livraison",
  "",
  "fonction afficher_livraison",
  "  dp-lire \"livraison\" \"$x\" long",
  "  set \"l_info\" \"Livraison prévue : {$x}\"",
  "",
  "# ── 3. Rendez-vous : bande de semaine (week-ends et jours complets désactivés) ──",
  "fonction maj_rdv",
  "  dp-rempli \"rdv\" \"$ok\"",
  "  si \"$ok\" = \"oui\" alors afficher_rdv",
  "  si \"$ok\" = \"non\" alors set \"rdv_info\" \"Choisissez un jour ouvré (les jours oranges sont complets).\"",
  "",
  "fonction afficher_rdv",
  "  dp-lire \"rdv\" \"$x\" long",
  "  set \"rdv_info\" \"Rendez-vous : {$x}\"",
  "",
  "fonction rdv_demain",
  "  dp-definir \"rdv\" \"demain\"",
  "  maj_rdv",
  "",
  "fonction rdv_semaine",
  "  dp-definir \"rdv\" \"+7\"",
  "  maj_rdv",
  "",
  "fonction rdv_effacer",
  "  dp-effacer \"rdv\"",
  "  maj_rdv",
  "",
  "# ── 4. Date de naissance : trois listes jour / mois / année ──",
  "fonction maj_naissance",
  "  dp-rempli \"naissance\" \"$ok\"",
  "  si \"$ok\" = \"non\" alors set \"age_info\" \"Choisissez le jour, le mois et l'année.\"",
  "  si \"$ok\" = \"oui\" alors calculer_age",
  "",
  "fonction calculer_age",
  "  dp-lire \"naissance\" \"$n\"",
  "  age \"$n\" \"$ans\"",
  "  set \"age_info\" \"Vous avez {$ans} ans.\"",
  "  si \"$ans\" < 18 alors set \"age_info\" \"Mineur : {$ans} ans — autorisation parentale requise.\"",
  "",
  "# ── 5. Boîte à outils : le même composant change de style et d'options par le code ──",
  "fonction lire_demo",
  "  dp-etat \"demo\" \"$e\"",
  "  si \"$e\" = \"vide\" alors set \"demo_valeur\" \"Aucune date choisie.\"",
  "  sauf-si \"$e\" = \"vide\" alors valeur_demo",
  "",
  "fonction valeur_demo",
  "  dp-lire \"demo\" \"$v\" long",
  "  set \"demo_valeur\" \"{$v}\"",
  "",
  "fonction style_demo s nom",
  "  dp-style \"demo\" \"{$s}\"",
  "  set \"demo_style\" \"Style : {$nom}\"",
  "  lire_demo",
);

const hint = "Chaque bouton ci-dessous est une ligne de code : dp-style, dp-jours-desactives, dp-option, dp-mode…";
const demoBtn = (id, text, x, y, w, bg, src) => button(id, text, x, y, w, 34, bg, src, { fontSize: 12 });
const widgets = [
  label("titre", "🏨 Réservations & rendez-vous", 40, 18, 800, 40, { fontSize: 30, fontWeight: "bold" }),
  label("aide", "Les 5 styles du sélecteur de date (déroulant, calendrier, bande de semaine, molettes, listes), tous pilotés par le code BERKIOS.", 40, 58, 1200, 22, { fontSize: 14, color: "#667085" }),

  // 1. Séjour
  ...card("c_sejour", "🏨 Séjour (calendrier, plage)", 40, 96, 380, 704),
  dp("sejour", "", 60, 140, 340, 392, {}, lines("quand changement", "  maj_sejour"),
    { dpStyle: "inline", dpMode: "range", dpMin: "aujourd'hui", dpShortcuts: false, dpTodayButton: false, dpDisabledDates: "2026-12-25, 2027-01-01", dpMarks: lines("2026-12-25|Noël (fermé)|rouge", "2027-01-01|Jour de l'An (fermé)|rouge") }),
  widget("dropdown", "chambre", "Chambre", 60, 548, 340, 36, S({ background: "#ffffff", radius: 8, borderWidth: 1, borderColor: "#d0d5dd" }), lines("quand changement", "  maj_sejour"), { options: ["Standard", "Suite"] }),
  label("r_periode", "Choisissez vos dates d'arrivée et de départ.", 60, 596, 340, 44, { fontSize: 14, fontWeight: "bold", color: "#344054" }),
  label("r_nuits", "—", 60, 644, 340, 24, { fontSize: 14, color: "#667085" }),
  label("r_total", "—", 60, 670, 340, 40, { fontSize: 28, fontWeight: "bold", color: "#2563eb" }),
  button("b_reserver", "Réserver", 60, 732, 190, 44, "#2563eb", lines("quand clic", "  reserver")),
  button("b_3nuits", "3 nuits dès demain", 260, 732, 140, 44, "#475467", lines("quand clic", "  trois_nuits"), { fontSize: 12 }),

  // 2. Livraison
  ...card("c_livr", "🚚 Livraison (deux champs liés)", 440, 96, 380, 224),
  dp("commande", "Date de commande", 460, 130, 340, 74, {}, lines("quand changement", "  maj_livraison"), { dpStyle: "popup", dpValue: "aujourd'hui", dpFormat: "long" }),
  dp("livraison", "Date de livraison", 460, 206, 340, 74, {}, lines("quand changement", "  afficher_livraison"), { dpStyle: "popup", dpDisabledDays: "dimanche", dpFormat: "long", dpPlaceholder: "Choisir la livraison" }),
  label("l_info", "", 460, 286, 340, 24, { fontSize: 13, color: "#344054" }),

  // 3. Rendez-vous
  ...card("c_rdv", "📅 Rendez-vous (bande de semaine)", 440, 336, 380, 280),
  dp("rdv", "", 460, 370, 340, 168, {}, lines("quand changement", "  maj_rdv"), { dpStyle: "strip", dpMin: "aujourd'hui", dpDisabledDays: "weekend", dpStripDays: 5, dpAccent: "#059669" }),
  label("rdv_info", "", 460, 542, 340, 24, { fontSize: 13, fontWeight: "bold", color: "#344054" }),
  button("b_rdv1", "Demain", 460, 574, 104, 32, "#059669", lines("quand clic", "  rdv_demain"), { fontSize: 12 }),
  button("b_rdv2", "Dans 1 semaine", 578, 574, 104, 32, "#059669", lines("quand clic", "  rdv_semaine"), { fontSize: 12 }),
  button("b_rdv3", "Effacer", 696, 574, 104, 32, "#475467", lines("quand clic", "  rdv_effacer"), { fontSize: 12 }),

  // 4. Naissance
  ...card("c_naiss", "🎂 Date de naissance (listes)", 440, 632, 380, 168),
  dp("naissance", "Date de naissance", 460, 666, 340, 96, {}, lines("quand changement", "  maj_naissance"), { dpStyle: "fields", dpMax: "aujourd'hui", dpYearMin: 1920 }),
  label("age_info", "", 460, 768, 340, 24, { fontSize: 13, fontWeight: "bold", color: "#344054" }),

  // 5. Boîte à outils
  ...card("c_demo", "🎛 Boîte à outils (le code change le style)", 840, 96, 400, 704),
  dp("demo", "", 860, 140, 360, 392, {}, lines("quand changement", "  lire_demo"), { dpStyle: "wheel" }),
  demoBtn("s_popup", "Champ", 860, 548, 68, "#2563eb", lines("quand clic", "  style_demo deroulant \"Champ déroulant\"")),
  demoBtn("s_inline", "Calendrier", 933, 548, 68, "#2563eb", lines("quand clic", "  style_demo calendrier \"Calendrier intégré\"")),
  demoBtn("s_strip", "Bande", 1006, 548, 68, "#2563eb", lines("quand clic", "  style_demo bande \"Bande de semaine\"")),
  demoBtn("s_wheel", "Molette", 1079, 548, 68, "#2563eb", lines("quand clic", "  style_demo molette \"Molettes\"")),
  demoBtn("s_fields", "Listes", 1152, 548, 68, "#2563eb", lines("quand clic", "  style_demo listes \"Listes jour / mois / année\"")),
  demoBtn("o_we", "Sans week-end", 860, 588, 84, "#7c3aed", lines("quand clic", "  dp-jours-desactives \"demo\" \"weekend\"", "  lire_demo")),
  demoBtn("o_all", "Tout autoriser", 952, 588, 84, "#7c3aed", lines("quand clic", "  dp-jours-desactives \"demo\" \"aucun\"")),
  demoBtn("o_sem", "N° de semaine", 1044, 588, 84, "#7c3aed", lines("quand clic", "  dp-option \"demo\" semaines vrai")),
  demoBtn("o_nosem", "Sans n°", 1136, 588, 84, "#7c3aed", lines("quand clic", "  dp-option \"demo\" semaines faux")),
  demoBtn("o_fr", "Français", 860, 628, 84, "#0b7a3e", lines("quand clic", "  dp-option \"demo\" langue fr-FR")),
  demoBtn("o_en", "English", 952, 628, 84, "#0b7a3e", lines("quand clic", "  dp-option \"demo\" langue en-US")),
  demoBtn("o_single", "Date seule", 1044, 628, 84, "#0b7a3e", lines("quand clic", "  dp-mode \"demo\" simple")),
  demoBtn("o_range", "Plage", 1136, 628, 84, "#0b7a3e", lines("quand clic", "  dp-mode \"demo\" plage")),
  demoBtn("a_bleu", "Bleu", 860, 668, 84, "#2563eb", lines("quand clic", "  dp-option \"demo\" accent bleu")),
  demoBtn("a_vert", "Vert", 952, 668, 84, "#059669", lines("quand clic", "  dp-option \"demo\" accent vert")),
  demoBtn("a_violet", "Violet", 1044, 668, 84, "#7c3aed", lines("quand clic", "  dp-option \"demo\" accent violet")),
  demoBtn("a_orange", "Orange", 1136, 668, 84, "#ea580c", lines("quand clic", "  dp-option \"demo\" accent orange")),
  label("demo_style", "Style : Molettes", 860, 710, 360, 22, { fontSize: 13, fontWeight: "bold", color: "#344054" }),
  label("demo_valeur", "Aucune date choisie.", 860, 734, 360, 22, { fontSize: 13, color: "#344054" }),
  label("demo_aide", hint, 860, 758, 360, 36, { fontSize: 11, color: "#667085" }),
];
// Le titre de la carte « Boîte à outils » reste lisible : le démarrage est déclenché par le premier composant.
widgets.find((w) => w.id === "sejour").script = script("sejour", lines("quand chargement", "  demarrer", "", "quand changement", "  maj_sejour"));

const project = {
  schemaVersion: "1.3", mode: "standalone",
  name: "Réservations — Sélecteurs de date",
  description: "Application de réservation : les 5 styles du sélecteur de date moderne (déroulant, calendrier, bande de semaine, molettes, listes) pilotés par le code BERKIOS (dp-definir, dp-lire, dp-plage, dp-limites, dp-marquer, dp-style…).",
  author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0", primaryLanguage: "fr", availableLanguages: ["fr"], codeLanguage: "fr",
  targets: ["windows", "macos", "linux", "android", "ios"], edition: "pro",
  canvas, layout: { mode: "absolute" }, dataModels: [], mainInterfaceId: "main", activeInterfaceId: "main",
  widgets,
  interfaces: [{ id: "main", name: "Réservations", kind: "page", canvas, layout: { mode: "absolute" }, script: { language: "fr", source: code }, widgets }],
};
const parsed = parseProject(project);
if (!parsed.project) throw new Error(`Projet invalide : ${JSON.stringify(parsed.errors ?? parsed)}`);
writeFileSync(outFile, JSON.stringify(parsed.project, null, 2) + "\n");
console.log(`✓ ${path.relative(root, outFile)} (${parsed.project.widgets.length} composants)`);
