/**
 * Adaptateur Bridge de KPartage (bibliothèque native `libraries-repo/kpartage`).
 *
 * - `KPARTAGE_COMMANDS` / `KPARTAGE_DEFINITIONS` alimentent la liste active et le registre des commandes système
 *   (les définitions viennent de `kpartage/src/commands.mjs`, source unique).
 * - Un `KPartageRuntime` est conservé par dossier de travail. Son état (identité, clés de lien, appareils, offres) est écrit
 *   HORS du workspace, dans `BERKIOS_KPARTAGE_HOME` ou `%LOCALAPPDATA%\BerkiosKPartage` / `~/.berkios/kpartage`,
 *   afin que les commandes `disque-*` ne puissent pas lire les clés.
 */
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { COMMANDS, COMMAND_IDS, KPartageRuntime, executeKPartageCommand } from '../libraries-repo/kpartage/src/index.mjs';

const DS = ['desktop', 'server'];
export const KPARTAGE_COMMANDS = COMMAND_IDS;
export const KPARTAGE_DEFINITIONS = Object.fromEntries(COMMANDS.map((c) => [
  c.id, ['partage', c.labels.fr, c.labels.en, c.labels.es, c.labels.sw, [...c.parameters], c.returns, DS, c.permission],
]));

const RUNTIMES = new Map();

function homeDir(options = {}) {
  if (options.kpartageHome) return path.resolve(options.kpartageHome);
  if (process.env.BERKIOS_KPARTAGE_HOME) return path.resolve(process.env.BERKIOS_KPARTAGE_HOME);
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) return path.join(process.env.LOCALAPPDATA, 'BerkiosKPartage');
  return path.join(os.homedir(), '.berkios', 'kpartage');
}

export function getKPartageRuntime(root, options = {}) {
  const key = path.resolve(root);
  let rt = RUNTIMES.get(key);
  if (!rt) {
    const stateDir = path.join(homeDir(options), createHash('sha256').update(key).digest('hex').slice(0, 16));
    rt = new KPartageRuntime({ workspace: key, stateDir });
    RUNTIMES.set(key, rt);
  }
  return rt;
}

/** Libère le runtime d'un workspace (tests, arrêt propre). */
export function resetKPartageRuntime(root) { RUNTIMES.delete(path.resolve(root)); }

export async function executeKPartageBridgeCommand(command, args, { root, options = {} }) {
  return executeKPartageCommand(getKPartageRuntime(root, options), command, args);
}
