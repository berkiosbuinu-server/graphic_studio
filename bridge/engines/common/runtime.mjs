// Runtime commun au moteur Rust : lecteur compilé, cache Rust et outil rcedit facultatif.
import { spawn } from "node:child_process";
import { access, readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const STUDIO_DIR = path.resolve(here, "..", "..", "..", "studio");
export function engineHome(env = process.env, platform = process.platform) {
  if (env.BERKIOS_ENGINE_HOME) return path.resolve(env.BERKIOS_ENGINE_HOME);
  if (platform === "win32") return path.join(env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "BerkiosEngine");
  return path.join(os.homedir(), ".berkios-engine");
}
const has = async (p) => { try { await access(p); return true; } catch { return false; } };
function run(command, cwd, timeoutMs = 15 * 60 * 1000) {
  return new Promise((resolve) => {
    let output = "", settled = false;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve(r); };
    const child = spawn(command, [], { cwd, shell: true, windowsHide: true, env: { ...process.env } });
    const timer = setTimeout(() => { child.kill(); finish({ ok: false, output: `${output}\\nDélai dépassé.` }); }, timeoutMs);
    child.stdout?.on("data", b => { output = (output + b.toString()).slice(-12000); });
    child.stderr?.on("data", b => { output = (output + b.toString()).slice(-12000); });
    child.on("error", e => finish({ ok: false, output: `${output}\\n${e.message}` }));
    child.on("close", code => finish({ ok: code === 0, output }));
  });
}
async function newestMtime(dir) {
  let newest = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist") continue;
    const p = path.join(dir, e.name);
    const t = e.isDirectory() ? await newestMtime(p) : (await stat(p)).mtimeMs;
    if (t > newest) newest = t;
  }
  return newest;
}
export async function resolvePlayer({ build = true, env = process.env } = {}) {
  if (env.BERKIOS_PLAYER_DIST) {
    const dist = path.resolve(env.BERKIOS_PLAYER_DIST);
    return (await has(path.join(dist, "index.html"))) ? { ok: true, dist, source: "env" } : { ok: false, reason: "player_env_invalid", message: `BERKIOS_PLAYER_DIST ne contient pas index.html : ${dist}` };
  }
  const dist = path.join(STUDIO_DIR, "dist");
  let fresh = false;
  if (await has(path.join(dist, "index.html"))) {
    const built = (await stat(path.join(dist, "index.html"))).mtimeMs;
    fresh = (await newestMtime(path.join(STUDIO_DIR, "src"))) <= built && (await stat(path.join(STUDIO_DIR, "index.html"))).mtimeMs <= built;
  }
  if (fresh) return { ok: true, dist, source: "cache" };
  if (!build) {
    // Un lecteur déjà compilé mais plus ancien que les sources reste utilisable pour l'aperçu.
    if (await has(path.join(dist, "index.html"))) return { ok: true, dist, source: "stale" };
    return { ok: false, reason: "player_not_built", message: `Le lecteur BERKIOS n'est pas compilé (fichier attendu : ${path.join(dist, "index.html")}).` };
  }
  if (!(await has(path.join(STUDIO_DIR, "node_modules")))) {
    const i = await run("npm install --no-audit --no-fund", STUDIO_DIR);
    if (!i.ok) return { ok: false, reason: "player_build_failed", message: `npm install du Studio a échoué.\\n${i.output}` };
  }
  const b = await run("npm run build", STUDIO_DIR);
  if (!b.ok || !(await has(path.join(dist, "index.html")))) return { ok: false, reason: "player_build_failed", message: `Compilation du lecteur (Studio) impossible.\\n${b.output}` };
  return { ok: true, dist, source: "built" };
}
export async function loadRcedit(env = process.env) {
  const prefix = path.join(engineHome(env), "native-host");
  const requireFrom = createRequire(path.join(prefix, "package.json"));
  let resolved;
  try { resolved = requireFrom.resolve("rcedit"); } catch { return null; }
  try {
    const mod = await import(pathToFileURL(resolved).href);
    const fn = mod.rcedit ?? mod.default?.rcedit ?? mod.default;
    return typeof fn === "function" ? fn : null;
  } catch { return null; }
}
