// Génère examples/Library/easyapi/clients-commandes/ : une application client-serveur qui utilise
// la base BERKIOS SQL (schéma dessiné dans le Studio) hébergée par AutoBackend.
//   clients-commandes.berkios.json  client (interface + scripts EasyAPI) — architecture « client-serveur »
//   schema-berkios-sql.json         schéma de la base tel que dessiné dans BERKIOS SQL (tables + relation)
// Usage : node --experimental-strip-types scripts/build-autobackend-example.mjs   (Node 22.18+ ; depuis la racine)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { designerToModels } = await import(pathToFileURL(path.join(root, "studio/src/autobackend-sql.ts")).href);
const dir = path.join(root, "examples/Library/easyapi/clients-commandes");
mkdirSync(dir, { recursive: true });

// ── Schéma BERKIOS SQL (même format que le concepteur) ──
export const TABLES = [
  { name: "clients", columns: [
    { name: "id", type: "AUTOENTIER", primary: true },
    { name: "nom", type: "TEXTE", required: true },
    { name: "email", type: "TEXTE", unique: true },
    { name: "ville", type: "TEXTE" },
  ] },
  { name: "commandes", columns: [
    { name: "id", type: "AUTOENTIER", primary: true },
    { name: "client_id", type: "ENTIER", required: true },
    { name: "produit", type: "TEXTE", required: true },
    { name: "montant", type: "DECIMAL" },
    { name: "payee", type: "BOOLEEN", defaultValue: "FAUX" },
  ] },
];
export const RELATIONS = [{ fromTable: "commandes", fromColumn: "client_id", toTable: "clients", toColumn: "id", onDelete: "CASCADE" }];
const converted = designerToModels(TABLES, RELATIONS);
const schema = { models: converted.models, relations: converted.relations };
writeFileSync(path.join(dir, "schema-berkios-sql.json"), JSON.stringify({ tables: TABLES, relations: RELATIONS, autobackend: schema }, null, 2) + "\n");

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
const show = (verbe) => ['  code-http "$code"', '  formater-json "$r" "reponse"', `  concatener "etat" "${verbe} — HTTP " "$code"`];

const widgets = [
  label("entete", "Clients & commandes — base BERKIOS SQL sur AutoBackend", 24, 16, 912, 44),
  input("serveur", "Adresse du backend (https://server.berkios.online/ab/<id>)", 24, 76, 520, "url"),
  input("cle", "Jeton (rempli à la connexion)", 560, 76, 376),
  input("email", "E-mail", 24, 128, 280, "email"),
  input("mdp", "Mot de passe", 320, 128, 224, "password"),
  button("connecter", "Se connecter", 560, 128, 160, lines("quand clic", '  obligatoire "serveur"', '  serveur-api "serveur"',
    '  concatener "$corps" \'{"email":"\' "email" \'","password":"\' "mdp" \'"}\'',
    '  appeler-api "$r" "POST" "/v1/_auth/login" "$corps"', '  code-http "$code"',
    '  extraire "$r" "data.token" "cle"', '  concatener "etat" "Connexion — HTTP " "$code"')),
  button("sante", "Tester", 736, 128, 200, lines("quand clic", '  serveur-api "serveur"', '  appeler-api "$r" "GET" "/v1/_health"', ...show("État du serveur"))),
  label("etat", "", 24, 184, 912, 30),
  input("c_nom", "Nom du client", 24, 226, 220),
  input("c_email", "E-mail du client", 260, 226, 240, "email"),
  input("c_ville", "Ville", 516, 226, 200),
  button("ajouter_client", "Ajouter le client", 732, 226, 204, lines("quand clic", '  obligatoire "c_nom"', '  serveur-api "serveur"',
    '  concatener "$corps" \'{"nom":"\' "c_nom" \'","email":"\' "c_email" \'","ville":"\' "c_ville" \'"}\'',
    '  appeler-api "$r" "POST" "/v1/clients" "$corps" "cle"', ...show("Client ajouté"))),
  input("o_client", "N° du client (champ id)", 24, 290, 150, "number"),
  input("o_produit", "Produit", 190, 290, 250),
  input("o_montant", "Montant", 456, 290, 140, "number"),
  button("ajouter_commande", "Ajouter la commande", 612, 290, 324, lines("quand clic", '  obligatoire "o_client"', '  obligatoire "o_produit"', '  serveur-api "serveur"',
    '  concatener "$corps" \'{"client_id":\' "o_client" \', "produit":"\' "o_produit" \'", "montant":\' "o_montant" \'}\'',
    '  appeler-api "$r" "POST" "/v1/commandes" "$corps" "cle"', ...show("Commande ajoutée"))),
  button("lister_clients", "Lister les clients", 24, 354, 220, lines("quand clic", '  serveur-api "serveur"', '  appeler-api "$r" "GET" "/v1/clients?limit=20" "" "cle"', ...show("Clients"))),
  button("lister_commandes", "Lister les commandes", 260, 354, 240, lines("quand clic", '  serveur-api "serveur"', '  appeler-api "$r" "GET" "/v1/commandes?limit=20" "" "cle"', ...show("Commandes"))),
  input("ident", "Identifiant (suppression)", 516, 354, 200),
  button("supprimer_client", "Supprimer le client", 732, 354, 204, lines("quand clic", '  obligatoire "ident"', '  serveur-api "serveur"', '  concatener "$url" "/v1/clients/" "ident"',
    '  appeler-api "$r" "DELETE" "$url" "" "cle"', '  code-http "$code"', '  concatener "etat" "Suppression — HTTP " "$code"')),
  label("reponse", "", 24, 418, 912, 260),
  label("aide", "Le schéma (tables clients et commandes, relation commandes.client_id → clients.id) a été dessiné dans BERKIOS SQL avec le moteur « AutoBackend (serveur BERKIOS) » ; voir schema-berkios-sql.json et le README.", 24, 690, 912, 50),
];
const canvas = { width: 960, height: 760, background: "#f8fafc" };
const project = {
  ...base,
  name: "Clients & commandes — AutoBackend + BERKIOS SQL",
  description: "Application client-serveur dont la base de données est celle dessinée dans BERKIOS SQL, hébergée par AutoBackend (PostgreSQL) et appelée avec la bibliothèque EasyAPI.",
  author: "BERKIOS GRAPHIC — Exemples",
  appVersion: "1.0.0",
  architecture: "client-serveur",
  canvas,
  interfaces: [{ ...base.interfaces[0], name: "Clients et commandes", canvas, widgets }],
  widgets,
  libraries: [easyapi],
  dataModels: schema.models,
  dataRelations: schema.relations,
  createdAt: "2026-11-26T00:00:00.000Z",
  updatedAt: "2026-11-26T00:00:00.000Z",
};
writeFileSync(path.join(dir, "clients-commandes.berkios.json"), JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, dir), `(${widgets.length} composants, ${schema.models.length} modèles)`);
