/**
 * Hôte RunApp local : lance `excelpro-runner --serve` sur un paquet `.runapp` et rend un client prêt à l'emploi.
 * Utilisé par le Studio (aperçu), le moteur « site » (service compagnon) et les tests.
 * Le VBA est exécuté par le runtime Rust tel quel ; rien n'est traduit.
 */
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { RunAppRuntimeClient } from '../excel_engine/src/runtime-client.mjs';

const exe = process.platform === 'win32' ? 'excelpro-runner.exe' : 'excelpro-runner';

/** Cherche le binaire : variable d'environnement, dossier `runtime/` du bridge, puis PATH. */
export function findRunnerBinary(env = process.env) {
  const candidates = [env.BERKIOS_RUNAPP_RUNNER, path.join(path.dirname(new URL(import.meta.url).pathname), 'runtime', 'runapp', exe)].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  for (const dir of String(env.PATH || '').split(path.delimiter)) { const c = path.join(dir, exe); if (dir && fs.existsSync(c)) return c; }
  return null;
}

export async function startRunAppHost(packagePath, { binary = findRunnerBinary(), statePath = null, allowOrigins = [], token = null, timeoutMs = 15000 } = {}) {
  if (!binary) throw new Error('excelpro-runner introuvable (définir BERKIOS_RUNAPP_RUNNER ou placer le binaire dans bridge/runtime/runapp/).');
  const args = [packagePath, '--serve', '--exit-on-stdin-close'];
  if (token) args.push('--token', token);
  if (statePath) args.push('--state', statePath);
  for (const o of allowOrigins) args.push('--allow-origin', o);
  const child = spawn(binary, args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = ''; child.stderr.on('data', d => { stderr += d; });
  const info = await new Promise((resolve, reject) => {
    let buf = ''; const timer = setTimeout(() => { child.kill(); reject(new Error('Hôte RunApp : délai de démarrage dépassé')); }, timeoutMs);
    child.stdout.on('data', d => { buf += d; const i = buf.indexOf('\n'); if (i >= 0) { clearTimeout(timer); try { resolve(JSON.parse(buf.slice(0, i))); } catch (e) { reject(e); } } });
    child.on('exit', code => { clearTimeout(timer); reject(new Error(`Hôte RunApp arrêté (code ${code}) : ${stderr.trim()}`)); });
  });
  const client = RunAppRuntimeClient.local({ url: info.url, runnerToken: info.token });
  return {
    info, client, child,
    async stop() { try { child.stdin.end(); } catch {} await new Promise(r => { if (child.exitCode !== null) return r(); child.once('exit', r); setTimeout(() => { child.kill(); r(); }, 3000); }); },
  };
}

/** Rapport de compatibilité VBA/formules (analyse statique du runtime, rien n'est exécuté ni traduit). */
export function runCompat(packagePath, { binary = findRunnerBinary(), timeoutMs = 30000 } = {}) {
  if (!binary) return Promise.reject(new Error('excelpro-runner introuvable (définir BERKIOS_RUNAPP_RUNNER).'));
  return new Promise((resolve, reject) => {
    execFile(binary, [packagePath, '--compat'], { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && !stdout) return reject(new Error(String(stderr || err.message).trim()));
      try { resolve(JSON.parse(stdout)); } catch (e) { reject(new Error('Rapport de compatibilité illisible : ' + e.message)); }
    });
  });
}
