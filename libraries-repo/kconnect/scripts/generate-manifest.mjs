#!/usr/bin/env node
/** Régénère kconnect.manifest.json depuis src/commands.mjs. Usage : node scripts/generate-manifest.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildManifest } from '../src/commands.mjs';

const target = new URL('../kconnect.manifest.json', import.meta.url);
const next = `${JSON.stringify(buildManifest(), null, 2)}\n`;
if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(target, 'utf8'); } catch { /* absent */ }
  if (current !== next) { console.error('✗ kconnect.manifest.json n’est pas à jour : node scripts/generate-manifest.mjs'); process.exit(1); }
  console.log('✓ manifeste à jour');
} else {
  writeFileSync(target, next);
  console.log('✓ kconnect.manifest.json écrit');
}
