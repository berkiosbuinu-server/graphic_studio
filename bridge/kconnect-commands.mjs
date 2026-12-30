/**
 * Adaptateur Bridge de KConnect (bibliothèque native `libraries-repo/kconnect`).
 * Réutilise le runtime KPartage du dossier de travail (même identité, mêmes appareils) : KConnect devient son transport.
 * Permissions : `connect.read`, `connect.manage` (ouvre un port d'écoute sur le réseau local).
 */
import { COMMANDS, COMMAND_IDS, executeKConnectCommand } from '../libraries-repo/kconnect/src/index.mjs';
import { getKPartageRuntime } from './kpartage-commands.mjs';

const DS = ['desktop', 'server'];
export const KCONNECT_COMMANDS = COMMAND_IDS;
export const KCONNECT_DEFINITIONS = Object.fromEntries(COMMANDS.map((c) => [
  c.id, ['connexion', c.labels.fr, c.labels.en, c.labels.es, c.labels.sw, [...c.parameters], c.returns, DS, c.permission],
]));

export async function executeKConnectBridgeCommand(command, args, { root, options = {} }) {
  const rt = getKPartageRuntime(root, options);
  return executeKConnectCommand(rt, command, args);
}
