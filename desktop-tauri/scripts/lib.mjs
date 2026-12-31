// Fonctions pures de préparation (testées dans tests/prepare.test.mjs).

/** Extrait le triplet hôte de la sortie de `rustc -vV` (ex. x86_64-pc-windows-msvc). */
export function parseHostTriple(text) {
  const m = /^host:\s*(\S+)\s*$/m.exec(String(text || ""));
  return m ? m[1] : null;
}

/** Node ≥ 22.18 (même exigence que le Bridge). */
export function nodeVersionOk(version) {
  const [maj, min] = String(version || "").replace(/^v/, "").split(".").map((n) => Number(n));
  return Number.isFinite(maj) && (maj > 22 || (maj === 22 && (min || 0) >= 18));
}

/** Nom du binaire sidecar attendu par Tauri : node-<triplet>[.exe]. */
export function sidecarName(triple) {
  return `node-${triple}${triple.includes("windows") ? ".exe" : ""}`;
}

/** Fichiers du Bridge à ne PAS embarquer (sorties, tests, scripts .bat, dépendances de dev). */
export function bridgeFilter(relPath) {
  const p = String(relPath).replace(/\\/g, "/");
  if (!p) return true;
  const parts = p.split("/");
  if (parts.some((s) => s === "node_modules" || s === "output" || s === "tests")) return false;
  if (/\.bat$/i.test(p)) return false;
  return true;
}

/** Exemples embarqués : uniquement les projets .berkios / .berkios.json du dossier examples/. */
export function exampleFilter(name) {
  return /\.berkios(\.json)?$/i.test(String(name));
}

/** Compilateur BERKIOS CODE embarqué : sources seulement (sans dépendances, tests ni exemples). */
export function compilerFilter(relPath) {
  const parts = String(relPath).replace(/\\/g, "/").split("/");
  return !parts.some((s) => s === "node_modules" || s === "tests" || s === "examples");
}

/** Bibliothèques natives embarquées (kpartage, kconnect, berkrypt, passo, ftplab, catalogues .bkl) : sans tests, scripts ni dépendances copiées. */
export function librariesFilter(relPath) {
  const parts = String(relPath).replace(/\\/g, "/").split("/");
  return !parts.some((s) => s === "node_modules" || s === "test" || s === "tests" || s === "scripts");
}

/** Complément Excel : seul le volet (pane) et le module de synchronisation sont utiles à l'exécution. */
export function officeAddinFilter(relPath) {
  const p = String(relPath).replace(/\\/g, "/");
  if (!p) return true;
  const parts = p.split("/");
  if (parts.some((s) => s === "node_modules" || s === "tests")) return false;
  return !/\.md$/i.test(p);
}

/**
 * Fichiers sans lesquels le Bridge embarqué ne démarre pas ou une fonction annoncée casse.
 * Chemins relatifs à src-tauri/resources/. `required: true` → la préparation échoue s'il manque.
 */
export const RESOURCE_CHECKS = [
  { path: "bridge/server.mjs", required: true, why: "Bridge local" },
  { path: "berkios_android/prebuilt/client.apk", required: true, why: "client Android des projets Python (importé par le Bridge)" },
  { path: "bridge/editor-routes.mjs", required: true, why: "routes de BERKIOS Editor (importées par le Bridge)" },
  { path: "berkios_setup/engine/Cargo.toml", required: true, why: "BERKIOS SETUP : installateur des applications générées" },
  { path: "compiler/bin/berkios.mjs", required: true, why: "CLI lancé par BERKIOS Editor pour l'exécution réelle" },
  { path: "emulator/emulator-host.cjs", required: true, why: "démarrage du service d'émulation Desktop" },
  { path: "emulator/emulator.cjs", required: true, why: "sessions et passerelle de l'émulateur Desktop" },
  { path: "VERSION.txt", required: true, why: "version affichée par le Bridge" },
  { path: "compiler/src/index.mjs", required: true, why: "compilateur BERKIOS CODE" },
  { path: "compiler/src/registry.mjs", required: true, why: "registre de paquets" },
  { path: "libraries-repo/kpartage/src/index.mjs", required: true, why: "import statique du Bridge (kpartage)" },
  { path: "libraries-repo/kconnect/src/index.mjs", required: true, why: "import statique du Bridge (kconnect)" },
  { path: "libraries-repo/ftplab/src/index.mjs", required: true, why: "import statique du Bridge (ftplab)" },
  { path: "libraries-repo/passo/src/index.mjs", required: true, why: "mots de passe / comptes (passo)" },
  { path: "libraries-repo/berkrypt/src/index.mjs", required: true, why: "chiffrement (berkrypt)" },
  { path: "libraries-repo/berkrypt/node_modules/bcryptjs/package.json", required: true, why: "dépendance de berkrypt (npm install --omit=dev)" },
  { path: "libraries-repo/libraries", required: true, why: "catalogue de bibliothèques .bkl" },
  { path: "runtime_flutter/lib/data_command_runtime.dart", required: true, why: "copié dans chaque projet Flutter généré" },
  { path: "player/index.html", required: true, why: "lecteur BERKIOS pour les moteurs « berkios » et « native »" },
  { path: "office-addin/pane/index.html", required: false, why: "volet du complément Excel" },
  { path: "examples", required: false, why: "projets d'exemple" },
];

/** Retourne { missing, optionalMissing } à partir d'une fonction d'existence (injectable pour les tests). */
export function checkResources(exists, checks = RESOURCE_CHECKS) {
  const missing = [];
  const optionalMissing = [];
  for (const c of checks) {
    if (exists(c.path)) continue;
    (c.required ? missing : optionalMissing).push(c);
  }
  return { missing, optionalMissing };
}
