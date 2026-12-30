import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { executeSystemCommand, SYSTEM_COMMANDS } from '../system-commands.mjs';

let root;
test.beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'berkios-system-test-')); });
test.afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('publie un catalogue de commandes unique et explicite', () => {
  assert.ok(SYSTEM_COMMANDS.length >= 30);
  assert.equal(new Set(SYSTEM_COMMANDS).size, SYSTEM_COMMANDS.length);
});
test('crée, lit, ajoute et hache un fichier dans le workspace', async () => {
  await executeSystemCommand('disque-creer-fichier', ['notes/test.txt', 'Bonjour'], { root });
  assert.equal((await executeSystemCommand('disque-existe', ['notes/test.txt'], { root })).value, true);
  assert.deepEqual((await executeSystemCommand('disque-lire-lignes', ['notes/test.txt'], { root })).value, ['Bonjour']);
  await executeSystemCommand('disque-ajouter-texte', ['notes/test.txt', '\nBERKIOS'], { root });
  assert.equal(await readFile(path.join(root, 'notes/test.txt'), 'utf8'), 'Bonjour\nBERKIOS');
  assert.match((await executeSystemCommand('fichier-hachage', ['notes/test.txt'], { root })).value, /^[0-9a-f]{64}$/);
});
test('refuse la traversée du workspace', async () => {
  await assert.rejects(executeSystemCommand('disque-creer-fichier', ['../outside.txt', 'x'], { root }), { code: 'path_outside_root' });
});
test('ne permet pas de lire des variables environnement sensibles', async () => {
  await assert.rejects(executeSystemCommand('systeme-variable-lire', ['PATH_SECRET'], { root }), { code: 'sensitive_env_blocked' });
});
test('encode et décode Base64 et rejette les commandes non actives', async () => {
  const encoded = await executeSystemCommand('chaine-encoder-base64', ['BERKIOS'], { root });
  assert.equal((await executeSystemCommand('chaine-decoder-base64', [encoded.value], { root })).value, 'BERKIOS');
  await assert.rejects(executeSystemCommand('application-ouvrir', ['notepad'], { root }), { code: 'command_unavailable' });
});
