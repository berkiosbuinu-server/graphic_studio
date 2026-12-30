#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runConcurrencyProgram } from './concurrency-program-runtime.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const input = process.argv[2];
if (!input || input === '--help' || input === '-h') {
  console.log('Usage: node bridge/run-concurrency-program.mjs <programme.berkios>');
  process.exit(input ? 0 : 2);
}
try {
  const file = path.resolve(input);
  const program = JSON.parse(await readFile(file, 'utf8'));
  const result = await runConcurrencyProgram(program, { root: path.dirname(file) });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(JSON.stringify({ error: error?.code || 'program_failed', message: String(error?.message || error) }, null, 2));
  process.exitCode = 1;
}
