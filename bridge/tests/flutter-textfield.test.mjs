// Champ de texte simple (TextField) : le Dart généré lit la configuration du composant.
// Contrôle structurel uniquement (Flutter n'est pas disponible dans l'environnement de préparation) : `flutter analyze` reste nécessaire.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const project = {
  schemaVersion: "1.2", mode: "standalone", name: "Fiche", description: "Fiche", targets: ["windows"],
  widgets: [{
    id: "tf1", type: "input", name: "ville", text: "Ville", x: 10, y: 10, width: 300, height: 56, visible: true,
    componentId: "input.textfield", catalogType: "Champ de texte simple (TextField)",
    style: { background: "#ffffff", color: "#111827", fontSize: 14, borderWidth: 1, radius: 8, borderColor: "#cbd5e1" },
    validation: { maxLength: 40, required: true },
    textField: { variant: "filled", labelMode: "floating", placeholder: "Kinshasa", helper: "Ville de résidence", prefix: "🏙", suffix: "RDC", leadingIcon: "📍", clearable: true,
      showCounter: true, transform: "capitalize", trim: true, collapseSpaces: true, suggestions: ["Kinshasa", "Lubumbashi", "Goma"], suggestMode: "starts", boxEffect: "glow", enterNext: true },
  }],
};

test("le Dart généré gère le champ de texte simple moderne", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-textfield-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    for (const needle of [
      "componentId == 'input.textfield' ||", "componentId.isEmpty && (w['catalogType']", "ValueListenableBuilder<TextEditingValue>", "RawAutocomplete<String>", "TextInputFormatter.withFunction",
      "String _tfTransform(String value, String mode)", "String _tfFold(String value)", "floatingLabelBehavior:", "FloatingLabelBehavior.always", "helperText: tfHelper.isEmpty ? null : tfHelper",
      "prefixText: tfPrefix.isEmpty ? null : tfPrefix", "suffixText: tfSuffix.isEmpty ? null : tfSuffix", "Icons.close", "TextInputAction.next", "TextCapitalization.words",
      "Focus(", "RegExp(r' {2,}')", "BoxShadow(color: tfAccent.withOpacity(0.5)", "maxLengthEnforcement: MaxLengthEnforcement.enforced", "buildCounter:",
    ]) assert.ok(main.includes(needle), `manque : ${needle}`);
    // Les autres champs gardent le rendu générique, et le TextArea reste prioritaire sur sa branche.
    assert.ok(main.includes("maxLines: componentId == 'input.textarea' ? 4 : 1"));
    assert.ok(main.indexOf("componentId == 'input.textarea') {") < main.indexOf("componentId == 'input.textfield' ||"));
    // Aucune interpolation Dart accidentelle ni antislash perdu dans la nouvelle branche.
    const branch = main.slice(main.indexOf("componentId == 'input.textfield' ||"), main.indexOf("final excelBound = _isExcelBound(w);", main.indexOf("content = tfField;")));
    assert.ok(branch.length > 3000);
    assert.ok(!branch.includes("\\"), "pas d'antislash dans la branche TextField");
    assert.ok(!/\$[a-zA-Z{]/.test(branch), "pas d'interpolation Dart dans la branche TextField");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("le champ de saisie ordinaire (sans composant de catalogue) reçoit aussi le rendu moderne", async () => {
  const plain = { ...project, widgets: [{ ...project.widgets[0], id: "p1", componentId: undefined, catalogType: undefined, inputKind: "email", textField: undefined }] };
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-textfield-plain-"));
  try {
    await generateFlutterProject(plain, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    assert.ok(main.includes("(inputKind == 'text' || inputKind == 'email' || inputKind == 'tel' || inputKind == 'url')"));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
