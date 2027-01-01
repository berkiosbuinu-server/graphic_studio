// Génère examples/berkios-code/1.3/code-composants/11-carnet-depenses-100-commandes.berkios.json
// Usage : node scripts/build-cent-commandes-example.mjs   (depuis la racine du projet)
// Les modèles de composants sont repris de l'exemple 05 pour rester fidèles au schéma 1.3.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const [labelTpl, inputTpl, , , buttonTpl] = base.interfaces[0].widgets;

const HEADER = "# BERKIOS CODE v0.7.76 — script du composant\n";
const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const label = (id, text, x, y, w, h, extra) => make(labelTpl, id, text, x, y, w, h, extra);
const input = (id, text, x, y, w, kind = "text") => make(inputTpl, id, text, x, y, w, 42, { inputKind: kind });
const button = (id, text, x, y, w, source) => make(buttonTpl, id, text, x, y, w, 46, { script: { language: "fr", target: id, source: HEADER + source } });

const widgets = [
  label("titre", "Carnet de dépenses", 24, 20, 700, 46, { script: { language: "fr", target: "titre", source: HEADER + 'quand chargement\n  aujourdhui "date"\n  focaliser "libelle"' } }),
  input("libelle", "Libellé", 24, 90, 280),
  input("montant", "Montant", 320, 90, 200, "number"),
  input("date", "Date", 536, 90, 200, "date"),
  button("ajouter", "Ajouter", 752, 90, 184, [
    "quand clic",
    '  obligatoire "libelle" "montant" "date"',
    '  verifier "montant" > 0 "Le montant doit être positif."',
    '  est-date "date" "$ok"',
    '  verifier "$ok" = "true" "La date n\'est pas valide."',
    '  capitaliser "libelle"',
    '  liste-ajouter "depenses" "{libelle} ({date})"',
    '  liste-ajouter "$montants" "{montant}"',
    '  liste-somme "$montants" "total"',
    '  liste-taille "$montants" "$n"',
    '  calculate "moyenne" "total" / "$n"',
    '  arrondir "moyenne" 2',
    '  formater-nombre "total" 2',
    '  copier "date" "echeance"',
    '  ajouter-mois "echeance" 1',
    '  message "Dépense ajoutée : {libelle}"',
    '  clear "libelle"',
    '  clear "montant"',
    '  focaliser "libelle"',
  ].join("\n")),
  input("depenses", "Dépenses", 24, 160, 912),
  input("total", "Total", 24, 220, 220),
  input("moyenne", "Moyenne", 260, 220, 220),
  input("echeance", "Échéance (+1 mois)", 496, 220, 240, "date"),
  label("statut", "Statut", 752, 226, 184, 36),
  button("trier", "Trier la liste", 24, 300, 200, [
    "quand clic",
    '  liste-trier "depenses"',
    '  liste-unique "depenses"',
    '  message "Liste triée, sans doublon."',
  ].join("\n")),
  button("exporter", "Exporter (.txt)", 240, 300, 200, [
    "quand clic",
    '  liste-taille "$montants" "$n"',
    '  verifier "$n" > 0 "Aucune dépense à exporter."',
    '  liste-joindre "depenses" " | " "$ligne"',
    '  concatener "$texte" "$ligne" " — Total : " "total"',
    '  telecharger "depenses.txt" "$texte"',
    "  bip 880 80",
    '  message "Fichier depenses.txt enregistré."',
  ].join("\n")),
  button("rappel", "Vérifier l'échéance", 456, 300, 240, [
    "quand clic",
    '  obligatoire "echeance"',
    '  aujourdhui "$today"',
    '  ecart-jours "$today" "echeance" "$reste"',
    '  choisir "statut" "$reste" < 0 "En retard" "Dans les temps"',
    '  si "$reste" < 0 alors couleur "statut" "#d32f2f"',
    '  sauf-si "$reste" < 0 alors couleur "statut" "#2e7d32"',
    '  animer "statut" pulsation',
    '  message "Échéance dans {$reste} jour(s)."',
  ].join("\n")),
  button("effacer", "Tout effacer", 712, 300, 224, [
    "quand clic",
    '  confirmer "Effacer toutes les dépenses ?" "$ok"',
    '  si "$ok" = "true" alors clear "depenses"',
    '  si "$ok" = "true" alors clear "$montants"',
    '  si "$ok" = "true" alors clear "total"',
    '  si "$ok" = "true" alors clear "moyenne"',
    '  si "$ok" = "true" alors clear "echeance"',
    '  si "$ok" = "true" alors message "Carnet vidé."',
    '  sauf-si "$ok" = "true" alors message "Rien n\'a été effacé."',
  ].join("\n")),
  label("aide", "Exemple des 100 commandes ajoutées en v0.7.76 : validation (obligatoire, verifier, est-date), listes, dates, formats, couleur, animation, confirmation et export de fichier. Aucun JavaScript : tout est dans le code des composants.", 24, 380, 912, 70),
];

const project = {
  ...base,
  name: "Carnet de dépenses (100 commandes)",
  description: "Application généraliste : saisie validée, listes, calculs, dates, couleur, confirmation et export — entièrement écrite avec les commandes BERKIOS CODE v0.7.76.",
  canvas: { width: 960, height: 480, background: "#f8fafc" },
  interfaces: [{ ...base.interfaces[0], name: "Carnet de dépenses", canvas: { width: 960, height: 480, background: "#f8fafc" }, widgets }],
  widgets,
  createdAt: "2026-10-21T00:00:00.000Z",
  updatedAt: "2026-10-21T00:00:00.000Z",
};
const out = path.join(root, "examples/berkios-code/1.3/code-composants/11-carnet-depenses-100-commandes.berkios.json");
writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
console.log("✓", path.relative(root, out), `(${widgets.length} composants)`);
