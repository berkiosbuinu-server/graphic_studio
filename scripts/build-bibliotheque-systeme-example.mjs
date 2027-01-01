// Génère examples/Library/systeme/01-bloc-notes-systeme.berkios.json
// Usage : node scripts/build-bibliotheque-systeme-example.mjs   (depuis la racine du projet)
// L'exemple utilise la bibliothèque « systeme » : sa définition (libraries-repo/libraries/systeme.bkl) est EMBARQUÉE dans le projet
// (champ `libraries`), ce qui le rend ouvrable sans connexion et génère une application Flutter autonome.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const systeme = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/systeme.bkl"), "utf8"));
const [labelTpl, inputTpl, , , buttonTpl] = base.interfaces[0].widgets;

const HEADER = "# BERKIOS CODE v0.7.80 — script du composant (bibliothèque : systeme)\n";
const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, extra) => make(labelTpl, id, text, x, y, w, h, extra);
const input = (id, text, x, y, w, kind = "text") => make(inputTpl, id, text, x, y, w, 42, { inputKind: kind });
const button = (id, text, x, y, w, source) => make(buttonTpl, id, text, x, y, w, 46, { script: { language: "fr", target: id, source: HEADER + source } });

const widgets = [
  label("titre", "Bloc-notes", 24, 20, 700, 46, {
    script: { language: "fr", target: "titre", source: HEADER + ['quand chargement', '  restaurer-valeur "bloc-note" "note" "Ma première note"', '  focaliser "note"'].join("\n") },
  }),
  input("note", "Note", 24, 90, 852),
  button("sauvegarder", "Sauvegarder", 24, 160, 190, [
    "quand clic",
    '  sauvegarder-valeur "bloc-note" "note"',
    '  message "Note mémorisée pour la prochaine ouverture."',
  ].join("\n")),
  button("restaurer", "Restaurer", 230, 160, 190, [
    "quand clic",
    '  restaurer-valeur "bloc-note" "note" "Aucune note mémorisée"',
    '  message "Dernière note restaurée."',
  ].join("\n")),
  button("copier", "Copier", 436, 160, 190, [
    "quand clic",
    '  copier-valeur "note"',
  ].join("\n")),
  button("exporter", "Exporter (.txt)", 642, 160, 234, [
    "quand clic",
    '  obligatoire "note"',
    '  systeme.exporter-texte "bloc-note.txt" "note"',
    '  message "Fichier bloc-note.txt enregistré."',
  ].join("\n")),
  button("effacer", "Effacer", 24, 222, 190, [
    "quand clic",
    '  clear "note"',
    '  focaliser "note"',
  ].join("\n")),
  label("aide", "Exemple de la bibliothèque « systeme » (v1.0.0) : copier-valeur, exporter-texte, sauvegarder-valeur et restaurer-valeur sont des commandes ajoutées par la bibliothèque, utilisables comme les commandes intégrées. « Sauvegarder » garde la note pour la prochaine ouverture de l'application ; « systeme.exporter-texte » montre la forme qualifiée (bibliothèque.commande).", 24, 300, 852, 90),
];

const canvas = { width: 900, height: 420, background: "#f8fafc" };
const project = {
  ...base,
  name: "Bloc-notes (bibliothèque systeme)",
  description: "Note mémorisée entre deux ouvertures, copiée dans le presse-papiers et exportée en .txt grâce à la bibliothèque BERKIOS CODE « systeme ».",
  author: "BERKIOS GRAPHIC — Formation",
  appVersion: "1.0.0",
  canvas,
  interfaces: [{ ...base.interfaces[0], name: "Bloc-notes", canvas, widgets }],
  widgets,
  libraries: [systeme],
  createdAt: "2026-10-24T00:00:00.000Z",
  updatedAt: "2026-10-24T00:00:00.000Z",
};
const out = path.join(root, "examples/Library/systeme/01-bloc-notes-systeme.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, out), `(${widgets.length} composants, bibliothèque ${systeme.id}@${systeme.version})`);
