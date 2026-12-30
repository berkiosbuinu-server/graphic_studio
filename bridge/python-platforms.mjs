import { analyzePythonImports } from "./python-engine.mjs";
import { extractPythonSources } from "./python-build.mjs";

const ANDROID_BLOCKED = new Set(["tensorflow", "torch", "cv2", "jax", "mxnet"]);
const WEB_BLOCKED = new Set(["tensorflow", "torch", "cv2", "tkinter", "multiprocessing", "subprocess", "ctypes"]);

const WEB_PACKAGE_ALIASES = new Map([
  ["PIL", "pillow"], ["sklearn", "scikit-learn"], ["yaml", "pyyaml"],
  ["dateutil", "python-dateutil"], ["bs4", "beautifulsoup4"],
]);

function normalizeTarget(target) {
  const value = String(target || "").trim().toLowerCase();
  if (["android", "android-arm64", "android-arm"].includes(value)) return "android";
  if (["web", "wasm", "browser"].includes(value)) return "web";
  return value;
}

export async function createPythonPlatformPlan({ sources, target, projectId = "berkios-project" } = {}) {
  const platform = normalizeTarget(target);
  if (!["android", "web"].includes(platform)) {
    const error = new Error("La cible doit être android ou web.");
    error.code = "invalid_python_platform";
    throw error;
  }

  const extracted = extractPythonSources(sources);
  const imports = new Set();
  const stdlib = new Set();
  for (const item of extracted) {
    const code = item.code.replace(/\{\{berkios\.[A-Za-z_$][\w$]*\}\}/g, '""');
    const analysis = await analyzePythonImports(code);
    for (const name of analysis.imports || []) imports.add(name);
    for (const name of analysis.standardLibrary || []) stdlib.add(name);
  }

  const external = [...imports].filter(name => !stdlib.has(name));
  // Les modules standard interdits par l'environnement (ex. subprocess) doivent
  // être signalés même s'ils ne sont pas des dépendances pip.
  const blocked = [...imports].filter(name => (platform === "android" ? ANDROID_BLOCKED : WEB_BLOCKED).has(name));
  const packages = [...new Set(external.map(name => WEB_PACKAGE_ALIASES.get(name) || name))].sort();
  const warnings = [];
  if (platform === "android") {
    warnings.push("Chaquopy 17.2.0 est configuré automatiquement : Python 3.13, Android API 24 minimum et ABI arm64-v8a/x86_64.");
    warnings.push("La disponibilité des wheels dépend de chaque version Python et ABI Android. Les bibliothèques natives doivent être validées par un build Gradle sur la machine cible.");
    warnings.push("Le runtime Android s'exécute dans le processus de l'application : ne lancez pas de code non fiable.");
  } else {
    warnings.push("Pyodide s'exécute dans WebAssembly dans le navigateur. Les modules natifs CPython, accès système et processus externes ne sont pas disponibles.");
    warnings.push("Le générateur raccorde Pyodide et SQLite Web automatiquement. Les opérations de fichiers locaux et certaines API desktop du runtime Flutter nécessitent encore des adaptateurs navigateur.");
    warnings.push("Les paquets sont chargés depuis le dépôt Pyodide configuré. Pour un fonctionnement hors ligne, hébergez localement le runtime et les wheels compatibles.");
  }
  if (blocked.length) warnings.push(`Imports incompatibles avec ${platform} : ${blocked.join(", ")}.`);
  if (platform === "web" && packages.some(name => ["tensorflow", "torch", "opencv-python"].includes(name))) {
    warnings.push("Certaines bibliothèques de calcul intensif nécessitent un backend spécialisé ou un service distant sur le Web.");
  }

  return {
    schemaVersion: "1.4",
    engine: "BERKIOS_PYTHON",
    projectId: String(projectId).slice(0, 120),
    target: platform,
    runtime: platform === "android"
      ? { name: "Chaquopy", version: "17.2.0", python: "3.13", minAndroidApi: 24, recommendedAbis: ["arm64-v8a", "x86_64"] }
      : { name: "Pyodide", version: "314.0.8", python: "WebAssembly runtime", mode: "browser" },
    sources: extracted.map(item => item.name),
    imports: [...imports].sort(),
    packages,
    blockedImports: blocked,
    supported: blocked.length === 0,
    requiresNativeBuildValidation: platform === "android",
    requiresBrowserPackageValidation: platform === "web",
    requiresBrowserFileAdapter: platform === "web",
    warnings,
    runtimeStrategy: platform === "android"
      ? "Chaquopy + Flutter MethodChannel; automatic Gradle integration"
      : "Pyodide + JavaScript bridge + SQLite Web; browser file adapters still required"
  };
}
