// Génère examples/Library/requeto/requeto-client-api.berkios.json : client d'API HTTP construit avec la bibliothèque « requeto ».
// Usage : node scripts/build-requeto-example.mjs   (depuis la racine du projet)
// L'exemple embarque la bibliothèque (libraries-repo/libraries/requeto.bkl) : il s'ouvre sans rien installer.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "examples/Library/requeto");
mkdirSync(outDir, { recursive: true });
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/application-meteo.berkios.json"), "utf8"));
const lib = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/requeto.bkl"), "utf8"));
const tpl = base.interfaces[0].widgets.find((w) => w.id === "titre");
const inTpl = base.interfaces[0].widgets.find((w) => w.id === "ville");
const btnTpl = base.interfaces[0].widgets.find((w) => w.id === "btn_rechercher");

const DEFAULT_BASE = "https://jsonplaceholder.typicode.com";
const S = (extra) => ({ color: "#e2e8f0", background: "transparent", fontSize: 18, fontWeight: "normal", align: "left", radius: 0, borderColor: "transparent", borderWidth: 0, ...extra });
const make = (t, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(t), id, name: id, text, x, y, width, height, ...extra });
const script = (id, source) => ({ language: "fr", target: id, source });
const label = (id, text, x, y, w, h, style) => make(tpl, id, text, x, y, w, h, { style: S(style), script: null });
const input = (id, placeholder, x, y, w, h) => make(inTpl, id, placeholder, x, y, w, h, { script: null, style: S({ color: "#f8fafc", background: "#1e293b", fontSize: 17, radius: 10, borderColor: "#334155", borderWidth: 1 }) });
const button = (id, text, x, y, w, h, bg, source) => make(btnTpl, id, text, x, y, w, h, { script: script(id, source), style: S({ color: "#ffffff", background: bg, fontWeight: "bold", align: "center", radius: 12, fontSize: 16 }) });

// Lignes communes : lire les champs, construire l'adresse (joindre-url intégré + parametre-url de Requeto), la valider.
const PREPARE = [
  '  copier "adresse_base" "$b"',
  '  nettoyer "$b"',
  `  si "$b" = "" alors set "$b" "${DEFAULT_BASE}"`,
  '  copier "chemin_api" "$c"',
  '  nettoyer "$c"',
  '  joindre-url "$b" "$c" "$u"',
  '  parametre-url "$u" "param_nom" "param_valeur"',
  '  est-url "$u" "$ok"',
  '  si "$ok" != true alors set "etat" "❌ Adresse invalide : {$u}"',
  '  si "$ok" != true alors quitter',
  '  set "url_appelee" "🔗 {$u}"',
];
// Lignes communes : afficher type, taille, champ lu (champ-ou) et aperçu de la réponse brute $rep.
const SHOW = [
  '  longueur "$rep" "$n"',
  '  sous-texte "$rep" 1 1 "$p"',
  '  set "$type" "texte"',
  '  si "$p" = "[" alors set "$type" "tableau JSON"',
  '  si "$p" = "{" alors set "$type" "objet JSON"',
  '  set "taille" "📦 {$type} · {$n} caractères"',
  '  copier "champ_json" "$f"',
  '  nettoyer "$f"',
  '  champ-ou "$rep" "{$f}" "(champ absent ou réponse non JSON)" "$val"',
  '  si "$f" = "" alors set "$val" "(indiquez un champ à lire, ex. title)"',
  '  set "lecture" "🔎 {$f} → {$val}"',
  '  sous-texte "$rep" 1 140 "$ap"',
  '  set "apercu" "{$ap}"',
];
const sendScript = (title, fetchLines, doneLines) => ["# BERKIOS CODE — " + title + " (bibliothèque Requeto)", "quand clic", '  set "etat" "⏳ Requête en cours…"', ...PREPARE, ...fetchLines, ...SHOW, ...doneLines].join("\n");
const SEND = sendScript("envoi GET direct", ['  obtenir "$u" "$rep"'], ['  set "etat" "✅ Réponse reçue"']);
const CACHE = sendScript("envoi GET avec cache de 30 s", ['  obtenir-cache "$u" 30 "$rep"', '  age-cache "$u" "$age"'], ['  set "etat" "⚡ Réponse reçue · mémorisée depuis {$age} s (0 = requête à l\'instant, cache de 30 s)"']);
const CLEAR = ["# BERKIOS CODE — oublie la réponse mémorisée pour l'adresse affichée (bibliothèque Requeto)", "quand clic", ...PREPARE, '  vider-cache "$u"', '  set "etat" "🧹 Cache oublié : le prochain envoi refera la requête"'].join("\n");
const shortcut = (title, chemin, pnom, pval, champ) => ["# BERKIOS CODE — raccourci : " + title, "quand clic", `  set "chemin_api" "${chemin}"`, `  set "param_nom" "${pnom}"`, `  set "param_valeur" "${pval}"`, `  set "champ_json" "${champ}"`, '  set "etat" "Raccourci chargé : cliquez sur Envoyer."'].join("\n");

const W = 212;
const widgets = [
  label("titre", "🌐 Client API avec Requeto", 40, 14, 880, 52, { fontSize: 34, fontWeight: "bold", align: "center", color: "#f8fafc" }),
  label("sous_titre", "Requête HTTP GET · parametre-url, obtenir, champ-ou, obtenir-cache, age-cache, vider-cache", 40, 66, 880, 28, { fontSize: 15, align: "center", color: "#94a3b8" }),
  input("adresse_base", `Adresse de base (vide = ${DEFAULT_BASE})`, 40, 108, 880, 46),
  input("chemin_api", "Chemin (ex. posts/1)", 40, 164, 430, 46),
  input("champ_json", "Champ JSON à lire (ex. title ou 0.title)", 490, 164, 430, 46),
  input("param_nom", "Paramètre (ex. userId)", 40, 220, 210, 46),
  input("param_valeur", "Valeur (ex. 1)", 260, 220, 210, 46),
  button("r_article", "📄 Un article", 40, 276, W, 44, "#334155", shortcut("un article", "posts/1", "", "", "title")),
  button("r_articles", "📚 Articles de l'utilisateur 1", 262, 276, W, 44, "#334155", shortcut("articles filtrés par utilisateur", "posts", "userId", "1", "0.title")),
  button("r_utilisateur", "👤 Un utilisateur", 484, 276, W, 44, "#334155", shortcut("un utilisateur", "users/1", "", "", "address.city")),
  button("r_tache", "✅ Une tâche", 706, 276, W, 44, "#334155", shortcut("une tâche (booléen false conservé)", "todos/1", "", "", "completed")),
  button("b_envoyer", "▶ Envoyer", 40, 332, 280, 54, "#16a34a", SEND),
  button("b_cache", "⚡ Envoyer (cache 30 s)", 330, 332, 330, 54, "#2563eb", CACHE),
  button("b_vider", "🧹 Oublier le cache", 670, 332, 250, 54, "#475569", CLEAR),
  label("fond_resultat", "", 40, 402, 880, 246, { background: "#1e293b", radius: 14 }),
  label("etat", "Choisissez un raccourci puis cliquez sur Envoyer.", 60, 414, 840, 34, { fontSize: 20, fontWeight: "bold", color: "#fbbf24" }),
  label("url_appelee", "🔗 —", 60, 456, 840, 30, { fontSize: 15, color: "#93c5fd" }),
  label("taille", "📦 —", 60, 490, 840, 30, { fontSize: 15, color: "#cbd5e1" }),
  label("lecture", "🔎 —", 60, 524, 840, 38, { fontSize: 22, fontWeight: "bold", color: "#86efac" }),
  label("apercu", "", 60, 574, 840, 34, { fontSize: 14, color: "#94a3b8" }),
  label("aide", "GET uniquement (commande intégrée requete) : pas d'en-têtes, de corps ni de code HTTP. Internet requis ; dans le Studio web l'API doit autoriser CORS.", 40, 660, 880, 26, { fontSize: 13, color: "#64748b" }),
];

const canvas = { width: 960, height: 700, background: "#0f172a" };
const project = {
  schemaVersion: "1.3", mode: "standalone", name: "Client API (Requeto)",
  description: "Client d'API HTTP GET construit avec la bibliothèque « requeto » : adresse composée (joindre-url, parametre-url), envoi direct ou avec cache de 30 s (obtenir, obtenir-cache, age-cache, vider-cache), lecture d'un champ JSON avec valeur par défaut (champ-ou). API de démonstration : JSONPlaceholder, sans clé. Internet requis.",
  author: "BERKIOS GRAPHIC — Exemples", appVersion: "1.0.0",
  primaryLanguage: "fr", availableLanguages: ["fr", "en", "es", "sw"], codeLanguage: "fr",
  targets: ["windows", "macos", "linux", "android", "ios"], edition: "pro",
  canvas, layout: { mode: "absolute" }, dataModels: [],
  mainInterfaceId: "main", activeInterfaceId: "main",
  interfaces: [{ id: "main", name: "Client API", kind: "page", canvas, layout: { mode: "absolute" }, widgets }],
  widgets, libraries: [lib],
  createdAt: "2026-11-09T00:00:00.000Z", updatedAt: "2026-11-09T00:00:00.000Z",
};
writeFileSync(path.join(outDir, "requeto-client-api.berkios.json"), JSON.stringify(project, null, 2) + "\n");
console.log(`✓ examples/Library/requeto/requeto-client-api.berkios.json (${widgets.length} composants, bibliothèque requeto ${lib.version})`);
