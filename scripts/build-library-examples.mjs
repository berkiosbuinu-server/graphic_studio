// Génère un exemple Studio par bibliothèque BERKIOS CODE dans examples/Library/<nom>/.
// Lancer : node --experimental-strip-types scripts/build-library-examples.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateLibrary } from "../studio/src/model/libraries.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(path.join(root, p), "utf8"));
const base = read("examples/Library/systeme/01-bloc-notes-systeme.berkios.json");
const model = base.widgets.find((w) => w.type === "label");
const buttonModel = base.widgets.find((w) => w.type === "button");

export const EXAMPLES = {
  golib: ["Chemins de fichiers", ['name "$r" "/projets/facture/2026.pdf"']],
  numlib: ["Calcul matriciel", ['set "$a" "1, 2; 3, 4"', 'np_sum "$r" "$a"']],
  uuid: ["Identifiant unique", ['uuid4 "$r"']],
  randomy: ["Tirage aléatoire", ["seed 5", 'randint "$r" 1 6']],
  fichiers: ["Nom de fichier sûr", ['nom-fichier-sur "Rapport: 2026/01" "$r"']],
  batterie: ["Niveau de batterie (application Flutter)", ['niveau-batterie "$r"']],
};

for (const [id, [title, lines]] of Object.entries(EXAMPLES)) {
  // Forme normalisée, celle que le Studio réécrit à l’enregistrement.
  let library = validateLibrary(read(`libraries-repo/libraries/${id}.bkl`)).library;
  library = validateLibrary(library).library;
  const label = { ...model, id: "resultat", name: "resultat", text: "Résultat", x: 24, y: 88, width: 420, height: 44, script: null };
  const button = { ...buttonModel, id: "essayer", name: "essayer", text: "Essayer", x: 24, y: 24, width: 160, height: 44, buttonAction: { type: "none" },
    script: { ...(buttonModel.script ?? {}), source: ["quand clic", ...lines.map((l) => `  ${l}`), '  definir "resultat" "$r"'].join("\n") } };
  const widgets = [button, label];
  const canvas = { ...base.canvas, width: 480, height: 200 };
  const project = { ...base, name: `${title} (bibliothèque ${id})`, description: `Exemple de la bibliothèque « ${id} ».`, canvas,
    interfaces: [{ ...base.interfaces[0], name: "Accueil", canvas, widgets, code: undefined, script: undefined }], widgets, libraries: [library] };
  const dir = path.join(root, "examples/Library", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `exemple-${id}.berkios.json`), JSON.stringify(project, null, 2) + "\n");
}
