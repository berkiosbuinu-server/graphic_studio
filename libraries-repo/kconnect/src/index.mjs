/** KConnect — point d'entrée. */
export { KConnect, VERSION, DEFAULT_TCP_PORT } from './connect.mjs';
export { Discovery, DEFAULT_UDP_PORT } from './discovery.mjs';
export { FrameReader, encodeFrame, MAX_FRAME_BYTES } from './frames.mjs';
export { isPrivateAddress, checkEndpoint, classifyInterface, listLiaisons, liaisonInstructions, broadcastOf, LIAISON_TYPES } from './liaisons.mjs';
export { COMMANDS, COMMAND_IDS, PERMISSIONS, executeKConnectCommand, buildManifest, getKConnect, arreterKConnect } from './commands.mjs';
