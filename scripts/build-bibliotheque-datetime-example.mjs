// Génère examples/Library/datetime/02-echeances-datetime.berkios.json
// Usage : node scripts/build-bibliotheque-datetime-example.mjs   (depuis la racine du projet)
// Utilise DEUX bibliothèques, embarquées dans le projet : « datetime » (dates, durées, chronomètre) et « systeme » (copier-valeur).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const lib = (id) => JSON.parse(readFileSync(path.join(root, `libraries-repo/libraries/${id}.bkl`), "utf8"));
const [labelTpl, inputTpl, , , buttonTpl] = base.interfaces[0].widgets;

const HEADER = "# BERKIOS CODE v0.7.80 — script du composant (bibliothèques : datetime, systeme)\n";
const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, extra) => make(labelTpl, id, text, x, y, w, h, extra);
const input = (id, text, x, y, w, kind = "text") => make(inputTpl, id, text, x, y, w, 42, { inputKind: kind });
const button = (id, text, x, y, w, source) => make(buttonTpl, id, text, x, y, w, 46, { script: { language: "fr", target: id, source: HEADER + source } });

const widgets = [
  label("titre", "Échéances et chronomètre", 24, 20, 700, 46, {
    script: { language: "fr", target: "titre", source: HEADER + ["quand chargement", '  date-et-heure "maintenant"', '  jour-actuel "jour"', '  dans-jours "echeance" 30'].join("\n") },
  }),
  input("maintenant", "Maintenant", 24, 90, 260),
  input("jour", "Jour", 300, 90, 200),
  input("echeance", "Échéance", 516, 90, 240, "date"),
  input("reste", "Jours restants", 24, 160, 200),
  input("etat", "Échéance passée ?", 240, 160, 220),
  input("resume", "Résumé", 476, 160, 400),
  button("actualiser", "Actualiser l'heure", 24, 230, 200, ['quand clic', '  date-et-heure "maintenant"', '  jour-actuel "jour"'].join("\n")),
  button("trente", "Dans 30 jours", 240, 230, 200, ['quand clic', '  dans-jours "echeance" 30'].join("\n")),
  button("calculer", "Calculer", 456, 230, 200, [
    "quand clic", '  obligatoire "echeance"',
    '  jours-restants "echeance" "reste"', '  est-passee "echeance" "etat"',
    '  message "Calcul effectué."',
  ].join("\n")),
  button("copier", "Copier le résumé", 672, 230, 204, [
    "quand clic", '  obligatoire "reste"',
    '  copier "echeance" "$dcourte"', '  date-courte "$dcourte"',
    '  concatener "resume" "Échéance le " "$dcourte" " — " "reste" " jour(s)"',
    '  copier-valeur "resume"',
  ].join("\n")),
  input("duree", "Durée du chronomètre", 24, 300, 220),
  button("demarrer", "Démarrer le chrono", 260, 300, 210, ['quand clic', '  chrono-demarrer "chrono-exemple"', '  message "Chronomètre démarré."'].join("\n")),
  button("lire", "Lire le chrono", 486, 300, 190, ['quand clic', '  chrono-lire "chrono-exemple" "$secondes"', '  formater-duree "$secondes" "duree"'].join("\n")),
  label("aide", "Exemple de la bibliothèque « datetime » (13 commandes) associée à « systeme » : date-et-heure, jour-actuel, dans-jours, jours-restants, est-passee, date-courte, chrono-demarrer, chrono-lire, formater-duree et copier-valeur sont des commandes de bibliothèque. Le chronomètre est mémorisé : après « Démarrer », vous pouvez fermer puis rouvrir l'application générée avant de « Lire ».", 24, 380, 852, 90),
];

const canvas = { width: 900, height: 490, background: "#f8fafc" };
const project = {
  ...base,
  name: "Échéances et chronomètre (bibliothèque datetime)",
  description: "Date et heure, jours restants avant une échéance, résumé copié et chronomètre — avec les bibliothèques BERKIOS CODE « datetime » et « systeme ».",
  author: "BERKIOS GRAPHIC — Formation",
  appVersion: "1.0.0",
  canvas,
  interfaces: [{ ...base.interfaces[0], name: "Échéances", canvas, widgets }],
  widgets,
  libraries: [lib("datetime"), lib("systeme")],
  createdAt: "2026-10-24T00:00:00.000Z",
  updatedAt: "2026-10-24T00:00:00.000Z",
};
const out = path.join(root, "examples/Library/datetime/02-echeances-datetime.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, out), `(${widgets.length} composants, bibliothèques ${project.libraries.map((l) => `${l.id}@${l.version}`).join(", ")})`);
