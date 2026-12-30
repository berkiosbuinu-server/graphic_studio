/**
 * Adaptateur Bridge de ftpLab (bibliothèque native `libraries-repo/ftplab`) : client FTP / FTPS.
 * Permissions : `ftp.connect` (ouvrir/fermer une session), `ftp.read` (lister, lire, télécharger), `ftp.write` (envoyer, modifier, supprimer).
 * Les fichiers locaux restent confinés au dossier système autorisé (realpath, liens symboliques refusés) ; les adresses
 * privées sont refusées sauf BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK=1 (`options.allowPrivateNetwork`).
 */
import { COMMANDS, COMMAND_IDS, FtpLab, executeFtpLabCommand } from '../libraries-repo/ftplab/src/index.mjs';
import { within } from './system-command-support.mjs';

const DS = ['desktop', 'server'];
export const FTPLAB_COMMANDS = COMMAND_IDS;
export const FTPLAB_DEFINITIONS = Object.fromEntries(COMMANDS.map((c) => [
  c.id, ['ftp', c.labels.fr, c.labels.en, c.labels.es, c.labels.sw, [...c.parameters], c.returns, DS, c.permission],
]));

/** Une instance (donc des sessions) par dossier de travail. */
const LABS = new Map();
export function getFtpLab(root, options = {}) {
  let lab = LABS.get(root);
  if (!lab) { lab = new FtpLab({ resolveLocal: (p) => within(root, p) }); LABS.set(root, lab); }
  lab.allowPrivate = options.allowPrivateNetwork === true;
  return lab;
}
export async function resetFtpLab(root) {
  const lab = LABS.get(root); LABS.delete(root);
  if (lab) await lab.closeAll();
}

export async function executeFtpLabBridgeCommand(command, args, { root, options = {} }) {
  return executeFtpLabCommand(getFtpLab(root, options), command, args);
}
