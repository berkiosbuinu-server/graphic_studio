// Zone de texte multiligne (TextArea) : le Dart généré lit la configuration du composant.
// Contrôle structurel uniquement (Flutter n'est pas disponible ici) : `flutter analyze` reste nécessaire.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const project = {
  schemaVersion: "1.2", mode: "standalone", name: "Notes", description: "Notes", targets: ["windows"],
  widgets: [{
    id: "ta1", type: "input", name: "commentaire", text: "Commentaire", x: 10, y: 10, width: 320, height: 200, visible: true,
    componentId: "input.textarea", catalogType: "Zone de texte multiligne (TextArea)",
    style: { background: "#ffffff", color: "#111827", fontSize: 14, borderWidth: 0, radius: 0 },
    textArea: { rich: true, html: "<b>Bonjour</b><br>deuxième ligne", vAlign: "bottom", hAlign: "center", orientation: "bottom-up", scroll: "always", maxLength: 500, borderStyle: "solid", borderWidth: 2, borderColor: "#ff0000", borderSides: "b", borderRadius: 10, textEffect: "glow", boxEffect: "shadow", effectColor: "#2563eb", readOnly: false, lineHeight: 1.6, letterSpacing: 1, padding: 12, placeholder: "Votre commentaire" },
  }],
};

test("le Dart généré gère la zone de texte multiligne enrichie", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-textarea-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    for (const needle of [
      "componentId == 'input.textarea'", "expands: true", "TextInputType.multiline", "textAlignVertical: taVAlign", "TextAlignVertical.bottom",
      "taScrollMode == 'always'", "thumbVisibility: true", "ScrollConfiguration", "RotatedBox(quarterTurns: 3", "maxLengthEnforcement: MaxLengthEnforcement.enforced",
      "String _taPlain(String html)", "textAreaSeeded", "boxShadow: taBoxShadows", "shadows: taShadows",
    ]) assert.ok(main.includes(needle), `manque : ${needle}`);
    // Le champ monoligne générique reste inchangé pour les autres composants.
    assert.ok(main.includes("maxLines: componentId == 'input.textarea' ? 4 : 1"));
    // Aucune interpolation Dart accidentelle ni échappement perdu dans la nouvelle branche.
    const branch = main.slice(main.indexOf("componentId == 'input.textarea') {"), main.indexOf("final excelBound = _isExcelBound(w);"));
    assert.ok(branch.length > 1000);
    assert.ok(!branch.includes("\\"), "pas d'antislash dans la branche TextArea");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
