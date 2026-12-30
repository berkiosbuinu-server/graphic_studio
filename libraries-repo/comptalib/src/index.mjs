/** comptaLib — point d'entrée. */
export { ComptaLib, SNAPSHOT_FORMAT } from './engine.mjs';
export { COMMANDS, COMMAND_IDS, PERMISSIONS, executeComptaCommand, buildManifest } from './commands.mjs';
export { ComptaError } from './errors.mjs';
export { VERSION } from './constants.mjs';
export { parseMontant, formaterMontant, mulDiv } from './money.mjs';
export { calculerTva, planAmortissement, ecritureFacture, ecritureReglement, ecriturePaie, ecritureDotation } from './outils.mjs';
export { COMPTES_SYSCOHADA, JOURNAUX_DEFAUT, natureCompte } from './plan.mjs';

import { ComptaLib } from './engine.mjs';
import { VERSION } from './constants.mjs';
export const comptalib = Object.freeze({ version: VERSION, creer: (options) => new ComptaLib(options) });
export default comptalib;
