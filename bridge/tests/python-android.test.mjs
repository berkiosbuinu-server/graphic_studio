import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { content, readZip } from "../../berkios_android/lib/zip.mjs";
import { buildPythonAndroid } from "../python-android.mjs";

const project = (extra = {}) => ({
  programming: "python", name: "Été — Démo", appVersion: "1.2.3", pyCode: "import json\n",
  interfaces: [{ id: "a", name: "Accueil", canvas: { width: 400, height: 800 }, widgets: [{ id: "t", name: "t", type: "label", text: "Bonjour" }] }],
  ...extra,
});

test("emballe un projet Python dans un APK signé, avec la même clé d'une compilation à l'autre", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-apk-"));
  try {
    const keyFile = path.join(dir, "cle.pem");
    const first = await buildPythonAndroid({ project: project(), outputRoot: dir, keyFile });
    const key = await readFile(keyFile, "utf8");
    await buildPythonAndroid({ project: project(), outputRoot: dir, keyFile });
    assert.equal(await readFile(keyFile, "utf8"), key);
    assert.equal(new X509Certificate(key).publicKey.asymmetricKeyType, "rsa");
    assert.equal(first.packageId, "com.berkios.ete_demo");
    assert.equal(first.versionCode, 10203);
    const apk = await readFile(first.apkPath);
    assert.ok(apk.includes(Buffer.from("APK Sig Block 42")));
    const entries = new Map(readZip(apk).map((e) => [e.name, e]));
    for (const name of ["classes.dex", "assets/www/index.html", "assets/www/pyodide/pyodide.asm.wasm", "assets/www/engine/berkios_installer/runtime.py"]) assert.ok(entries.has(name), name);
    assert.equal(entries.get("resources.arsc").method, 0);
    for (const name of ["META-INF/MANIFEST.MF", "META-INF/BERKIOS.SF", "META-INF/BERKIOS.RSA"]) assert.ok(entries.has(name), name);
    assert.ok(content(entries.get("AndroidManifest.xml")).includes(Buffer.from("com.berkios.ete_demo", "utf16le")));
    assert.match(content(entries.get("assets/www/app/projet.berkios.json")).toString(), /Bonjour/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("refuse ce que l'application Android ne sait pas exécuter", async () => {
  await assert.rejects(buildPythonAndroid({ project: project({ pyCode: "import numpy as np\n" }) }), /numpy/);
  const camera = project();
  camera.interfaces[0].widgets.push({ id: "c", name: "c", type: "camera" });
  await assert.rejects(buildPythonAndroid({ project: camera }), /camera/);
});
