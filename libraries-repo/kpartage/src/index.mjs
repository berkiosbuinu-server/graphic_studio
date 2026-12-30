/** KPartage — point d'entrée. */
export { KPartage } from './engine.mjs';
export { KPartageRuntime } from './runtime.mjs';
export { MemoryHub } from './transport.mjs';
export { JsonFileStore, MemoryStore } from './store.mjs';
export { COMMANDS, COMMAND_IDS, PERMISSIONS, executeKPartageCommand, buildManifest } from './commands.mjs';
export { KPartageError } from './errors.mjs';
export { VERSION, PROTOCOL_VERSION, DEFAULT_LIMITS, RECEPTION_MODES, ITEM_TYPES } from './constants.mjs';
export { buildEnvelope, signEnvelope, verifyEnvelope, encodeEnvelope, decodeEnvelope } from './protocol.mjs';
export { createIdentity, validateCard, deriveLinkKey, pairingCode } from './identity.mjs';

import { KPartage } from './engine.mjs';
import { VERSION } from './constants.mjs';
export const kpartage = Object.freeze({ version: VERSION, creer: (options) => new KPartage(options) });
export default kpartage;
