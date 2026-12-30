import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(here, '..', 'passo.manifest.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
const registryPath = path.join(here, '..', '..', '..', 'compiler', 'src', 'system-command-registry.json');

test('le manifeste natif suit la version du paquet et n\'a pas de doublon', () => {
  assert.equal(manifest.format, 'berkios-native-library/1');
  assert.equal(manifest.version, pkg.version);
  const ids = manifest.commands.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of manifest.commands) assert.equal(c.permission, 'security.password');
});

test('le manifeste correspond au registre système du compilateur (si présent)', { skip: !safeExists(registryPath) }, () => {
  const reg = JSON.parse(readFileSync(registryPath, 'utf8')).commands;
  for (const c of manifest.commands) {
    const r = reg.find(x => x.id === c.id);
    assert.ok(r, `${c.id} absent du registre`);
    assert.deepEqual(r.parameters.map(p => p.name), c.parameters, c.id);
    assert.equal(r.returns, c.returns, c.id);
  }
  const passoIds = reg.filter(x => /passo|mot-de-passe|empreinte-mot/.test(x.id)).map(x => x.id).sort();
  assert.deepEqual(manifest.commands.map(c => c.id).sort(), passoIds);
});
function safeExists(p) { try { readFileSync(p); return true; } catch { return false; } }
