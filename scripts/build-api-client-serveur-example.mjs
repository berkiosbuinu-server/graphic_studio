// Génère examples/Library/easyapi/client-serveur/ : une application client-serveur complète avec la bibliothèque EasyAPI.
//   taches-client-serveur.berkios.json  client (interface + scripts EasyAPI) — architecture « client-serveur »
//   serveur.mjs                         serveur Node.js autonome exporté par le moteur d'API (même définition que celle du client)
//   openapi.json                        description OpenAPI 3.1 de l'API
// Usage : node scripts/build-api-client-serveur-example.mjs   (Node 22.18+ ; depuis la racine du projet)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { ApiBuilder } = await import(pathToFileURL(path.join(root, "studio/src/model/rest-api-engine.ts")).href);
const dir = path.join(root, "examples/Library/easyapi/client-serveur");
mkdirSync(dir, { recursive: true });

// ── Définition de l'API : la même pour le serveur exporté et pour l'essai dans le Studio ──
export const SEED = [
  { titre: "Lire le guide EasyAPI", projet: "Démarrage", fait: true, echeance: "2026-11-15" },
  { titre: "Lancer le serveur", projet: "Démarrage", fait: false, echeance: "2026-11-16" },
  { titre: "Ajouter une tâche depuis le client", projet: "Démarrage", fait: false, echeance: null },
];
const FIELDS = "titre:texte*, projet:texte, fait:booleen, echeance:date";
const api = new ApiBuilder();
api.create("Tâches", "/api", "1.0.0");
api.addResource("taches", FIELDS);
api.setSecure(true);
api.setCors("*");
api.setRateLimit(600);
api.newKey("app", "write");
writeFileSync(path.join(dir, "serveur.mjs"), api.exportServer());
writeFileSync(path.join(dir, "openapi.json"), api.openapi() + "\n");

// ── Client ──
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const easyapi = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/easyapi.bkl"), "utf8"));
const [labelTpl, inputTpl, , , buttonTpl] = base.interfaces[0].widgets;
const HEADER = "# BERKIOS CODE — script du composant (bibliothèque : easyapi)\n";
const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, extra) => make(labelTpl, id, text, x, y, w, h, extra);
const input = (id, text, x, y, w, kind = "text") => make(inputTpl, id, text, x, y, w, 42, { inputKind: kind });
const button = (id, text, x, y, w, source) => make(buttonTpl, id, text, x, y, w, 46, { script: { language: "fr", target: id, source: HEADER + source } });
const lines = (...l) => l.join("\n");
const json = (v) => JSON.stringify(v).replaceAll("'", " ");

// Chaque bouton fait un appel, lit le code HTTP et affiche la réponse mise en forme.
const show = (verbe) => ['  code-http "$code"', '  formater-json "$r" "reponse"', `  concatener "etat" "${verbe} — HTTP " "$code"`];
const startup = lines(
  "quand chargement",
  "  # Essai dans le Studio : la même API que le serveur, simulée sans réseau (voir serveur.mjs).",
  '  nouvelle-api "Tâches" "/api" "1.0.0"',
  `  ressource "taches" "${FIELDS}"`,
  "  securiser-api",
  '  creer-cle "app" "ecriture" "cle"',
  `  donnees-api "taches" '${json(SEED)}'`,
  '  concatener "etat" "Mode essai : API simulée dans le Studio (aucun serveur)."',
);
const widgets = [
  label("entete", "Tâches — application client-serveur EasyAPI", 24, 16, 912, 44, { script: { language: "fr", target: "entete", source: HEADER + startup } }),
  input("serveur", "Serveur (vide = essai dans le Studio)", 24, 76, 420, "url"),
  input("cle", "Clé d'API", 460, 76, 300),
  button("connecter", "Se connecter", 776, 76, 160, lines("quand clic", '  serveur-api "serveur"', '  appeler-api "$r" "GET" "/api/health"', ...show("Connecté"))),
  label("etat", "", 24, 130, 912, 30),
  input("tache_titre", "Titre de la tâche", 24, 176, 300),
  input("tache_projet", "Projet", 340, 176, 220),
  button("ajouter", "Ajouter", 576, 176, 160, lines("quand clic", '  obligatoire "tache_titre"',
    '  concatener "$corps" \'{"titre":"\' "tache_titre" \'","projet":"\' "tache_projet" \'","fait":false}\'',
    '  appeler-api "$r" "POST" "/api/taches" "$corps" "cle"', ...show("Tâche ajoutée"))),
  button("importer", "Importer 5 exemples", 752, 176, 184, lines("quand clic",
    `  appeler-api "$r" "POST" "/api/taches/bulk" '${json([1, 2, 3, 4, 5].map((n) => ({ titre: `Tâche importée ${n}`, projet: "Import", fait: false })))}' "cle"`,
    ...show("Import en masse"))),
  input("ident", "N° de tâche", 24, 240, 130, "number"),
  button("terminer", "Marquer faite", 170, 240, 160, lines("quand clic", '  obligatoire "ident"', '  concatener "$url" "/api/taches/" "ident"',
    '  appeler-api "$r" "PATCH" "$url" \'{"fait":true}\' "cle"', ...show("Mise à jour"))),
  button("supprimer", "Supprimer", 346, 240, 150, lines("quand clic", '  obligatoire "ident"', '  concatener "$url" "/api/taches/" "ident"',
    '  appeler-api "$r" "DELETE" "$url" "" "cle"', '  code-http "$code"', '  concatener "etat" "Suppression — HTTP " "$code"', '  vider "reponse"')),
  input("apres", "Après le n°", 512, 240, 130, "number"),
  input("recherche", "Recherche", 658, 240, 170),
  button("lister", "Lister", 844, 240, 92, lines("quand clic", '  par-defaut "apres" "0"', '  concatener "$url" "/api/taches?limit=5&after=" "apres" "&q=" "recherche"',
    '  appeler-api "$r" "GET" "$url" "" "cle"', ...show("Page de 5 tâches"))),
  label("reponse", "", 24, 304, 912, 300),
  label("aide", "Bibliothèque easyapi : nouvelle-api, ressource, donnees-api, securiser-api, creer-cle, serveur-api, appeler-api, code-http. « Lister » lit 5 tâches ; recopiez next_after dans « Après le n° » pour la page suivante.", 24, 616, 912, 50),
];
const canvas = { width: 960, height: 690, background: "#f8fafc" };
const project = {
  ...base,
  name: "Tâches — client-serveur EasyAPI",
  description: "Application client-serveur : un client BERKIOS (bibliothèque EasyAPI) et son serveur Node.js autonome exporté par le moteur d'API. Sans serveur, le client s'essaie avec une API simulée dans le Studio.",
  author: "BERKIOS GRAPHIC — Exemples",
  appVersion: "1.0.0",
  architecture: "client-serveur",
  canvas,
  interfaces: [{ ...base.interfaces[0], name: "Tâches", canvas, widgets }],
  widgets,
  libraries: [easyapi],
  createdAt: "2026-11-09T00:00:00.000Z",
  updatedAt: "2026-11-09T00:00:00.000Z",
};
const out = path.join(dir, "taches-client-serveur.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, dir), `(${widgets.length} composants, serveur.mjs, openapi.json)`);
