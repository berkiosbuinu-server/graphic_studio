import test from "node:test";
import assert from "node:assert/strict";
import { PYTHON_CATALOG, pythonCatalog, pythonStatus, executePython, analyzePythonImports, endPythonSession } from "../python-engine.mjs";

test("le catalogue BERKIOS PYTHON expose les bibliothèques prioritaires et leurs imports réels", () => {
  const ids = new Set(PYTHON_CATALOG.map(x => x.id));
  for (const id of ["numpy", "pandas", "matplotlib", "pillow", "reportlab", "scipy", "tensorflow"]) assert.ok(ids.has(id), `catalogue incomplet: ${id}`);
  assert.equal(PYTHON_CATALOG.find(x => x.id === "pillow").importName, "PIL");
});

test("le statut Python expose un état explicite", async () => {
  const status = await pythonStatus();
  assert.equal(typeof status.available, "boolean");
  if (status.available) assert.ok(status.version || status.versionText || status.probeError);
});

test("le catalogue associe état de prise en charge et état d'installation", async () => {
  const result = await pythonCatalog();
  assert.ok(Array.isArray(result.libraries));
  assert.ok(result.libraries.every(x => x.supported === true && typeof x.installed === "boolean"));
});

test("le moteur exécute explicitement un fragment Python et capture stdout", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const result = await executePython({ code:"print('BERKIOS_PYTHON_TEST')" });
  assert.equal(result.ok, true);
  assert.match(result.stdout, /BERKIOS_PYTHON_TEST/);
});

test("l'analyse statique détecte les imports Pillow et NumPy", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const result = await analyzePythonImports("from PIL import Image\nimport numpy as np");
  assert.deepEqual(result.imports, ["PIL", "numpy"]);
  assert.deepEqual(result.libraries.map(x => x.id).sort(), ["numpy", "pillow"]);
});


test("print Python expose les messages et les sorties ciblées vers les composants BERKIOS", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const result = await executePython({ code: [
    "print('Message visible')",
    "print('Valeur du label', target='result')",
    "print(' ligne 2', target='result')",
    "print('Valeur du panneau', component='details')",
  ].join("\n") });
  assert.equal(result.ok, true);
  assert.equal(result.stdout, "Message visible\n");
  assert.deepEqual(result.widget_outputs, [
    { target: "result", text: "Valeur du label\n" },
    { target: "result", text: " ligne 2\n" },
    { target: "details", text: "Valeur du panneau\n" },
  ]);
});

test("le dossier de travail du projet est réellement le dossier courant de Python", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const { mkdtempSync, realpathSync, existsSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "berkios-cwd-")));
  try {
    const result = await executePython({ code: "import os\nopen('sortie.txt', 'w').write('ok')\nprint(os.getcwd(), target='$dossier', end='')", workingDirectory: dir });
    assert.equal(result.ok, true, result.error);
    assert.equal(realpathSync(result.widget_outputs[0].text), dir);
    assert.ok(existsSync(path.join(dir, "sortie.txt")), "le fichier doit être écrit dans le dossier du projet");
    await assert.rejects(() => executePython({ code: "print(1)", workingDirectory: "relatif" }), /chemin absolu/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("un gros bloc Python (au-delà de la limite de ligne de commande Windows et Linux) s'exécute, accents compris", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const donnees = "é".repeat(40) + "x".repeat(60);
  const code = `donnees = ${JSON.stringify(Array.from({ length: 950 }, () => donnees).join("|"))}\nprint(len(donnees.split("|")), donnees[:3], target="$n", end="")`;
  assert.ok(code.length > 90000 && code.length <= 100000, `taille de test : ${code.length}`);
  const result = await executePython({ code });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.widget_outputs[0].text, "950 ééé");
});

test("une session Python partage imports, fonctions et variables entre segments et exporte les scalaires", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const sessionId = "test" + Date.now().toString(36);
  try {
    const a = await executePython({ sessionId, code: "import math\ndef double(n):\n    return n * 2\nrows = [1, 2, 3]\ntotal = sum(rows)" });
    assert.equal(a.ok, true, a.error);
    assert.deepEqual(a.exports, { total: 6 });
    const b = await executePython({ sessionId, code: "print(double(total), math.sqrt(16))\ntotal += 1\nberkios_set('$z', 42)" });
    assert.equal(b.ok, true, b.error);
    assert.equal(b.stdout, "12 4.0\n");
    assert.deepEqual(b.exports, { total: 7 });
    assert.deepEqual(b.widget_outputs, [{ target: "$z", text: "42", replace: true }]);
    const sans = await executePython({ code: "print(total)" });
    assert.equal(sans.ok, false);
    await assert.rejects(() => executePython({ sessionId: "../evil", code: "print(1)" }), /session Python invalide/);
  } finally { await endPythonSession(sessionId); }
});

test("une session Python conserve les objets non picklables entre segments", async () => {
  const status = await pythonStatus();
  if (!status.available) return;
  const sessionId = "objects" + Date.now().toString(36);
  try {
    const first = await executePython({ sessionId, code: "import tempfile\nopened = tempfile.TemporaryFile(mode='w+t')\nopened.write('objet vivant')\nopened.seek(0)\nclass SessionObject:\n    def __init__(self, value): self.value = value\ninstance = SessionObject(73)" });
    assert.equal(first.ok, true, first.error);
    const second = await executePython({ sessionId, code: "print(opened.read(), instance.value)\nopened.seek(0)" });
    assert.equal(second.ok, true, second.error);
    assert.equal(second.stdout, "objet vivant 73\n");
    assert.equal(second.sessionPersistent, true);
  } finally { await endPythonSession(sessionId); }
});

// Régression : sous Windows (cp1252), « ⭐ » provoquait « surrogates not allowed ».
test("les emojis et accents passent quel que soit l'encodage du système", async () => {
  const before = process.env.PYTHONIOENCODING;
  process.env.PYTHONIOENCODING = "cp1252:surrogateescape"; // simule Windows
  try {
    for (const sessionId of ["utf8-test", undefined]) {
      const result = await executePython({ code: 'print("⭐ é 📚")', sessionId });
      assert.equal(result.ok, true, result.error);
      assert.equal(result.stdout.trim(), "⭐ é 📚");
    }
  } finally {
    if (before === undefined) delete process.env.PYTHONIOENCODING; else process.env.PYTHONIOENCODING = before;
    await endPythonSession("utf8-test");
  }
});
