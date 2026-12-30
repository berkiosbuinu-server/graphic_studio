#!/usr/bin/env node
/** Synchronise compiler/src/system-command-registry.json depuis le registre du Bridge (source de vérité).
 *  Usage : node scripts/sync-system-command-registry.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { SYSTEM_COMMAND_REGISTRY } from '../bridge/system-command-registry.mjs';

const target = new URL('../compiler/src/system-command-registry.json', import.meta.url);
const next = `${JSON.stringify({ schemaVersion: '1.0.0', commands: SYSTEM_COMMAND_REGISTRY }, null, 2)}\n`;
let current = '';
try { current = readFileSync(target, 'utf8'); } catch { /* absent */ }
if (process.argv.includes('--check')) {
  if (current !== next) { console.error('✗ compiler/src/system-command-registry.json n’est pas à jour : node scripts/sync-system-command-registry.mjs'); process.exit(1); }
  console.log(`✓ catalogue du compilateur à jour (${SYSTEM_COMMAND_REGISTRY.length} commandes)`);
} else {
  writeFileSync(target, next);
  console.log(`✓ ${SYSTEM_COMMAND_REGISTRY.length} commandes écrites dans compiler/src/system-command-registry.json`);
}
