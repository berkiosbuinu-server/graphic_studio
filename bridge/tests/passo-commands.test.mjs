import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executeExtraSystemCommand, EXTRA_SYSTEM_COMMANDS } from '../system-commands-extra.mjs';

test('Passo commands are registered in the native Bridge', () => {
  for (const name of ['berkrypt-hasher', 'berkrypt-verifier', 'berkrypt-sel-generer', 'berkrypt-empreinte-valider', 'berkrypt-cout-lire', 'berkrypt-mise-a-jour-requise', 'mot-de-passe-hacher', 'mot-de-passe-verifier', 'mot-de-passe-hacher-pbkdf2', 'passo-algorithmes', 'passo-version', 'passo-utilisateur-enregistrer', 'passo-authentifier', 'passo-session-verifier', 'passo-session-revoquer', 'passo-mot-de-passe-changer', 'passo-sessions-purger']) {
    assert.ok(EXTRA_SYSTEM_COMMANDS.includes(name), `${name} doit être enregistré`);
  }
});

test('Bridge can hash and verify a password through Passo PBKDF2', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-passo-'));
  try {
    const hash = await executeExtraSystemCommand('mot-de-passe-hacher-pbkdf2', ['mot de passe de test'], { root });
    assert.equal(typeof hash.value, 'string');
    const ok = await executeExtraSystemCommand('mot-de-passe-verifier', ['mot de passe de test', hash.value], { root });
    const bad = await executeExtraSystemCommand('mot-de-passe-verifier', ['autre mot de passe', hash.value], { root });
    assert.equal(ok.value, true);
    assert.equal(bad.value, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Bridge exposes Passo SQLite registration and session lifecycle', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-passo-auth-'));
  try {
    const created = await executeExtraSystemCommand('passo-utilisateur-enregistrer', ['admin', 'MonSecretFort2026!'], { root });
    assert.equal(created.value.cree, true);
    const login = await executeExtraSystemCommand('passo-authentifier', ['admin', 'MonSecretFort2026!'], { root });
    assert.equal(login.value.ok, true);
    const verified = await executeExtraSystemCommand('passo-session-verifier', [login.value.token], { root });
    assert.equal(verified.value.utilisateur, 'admin');
    const revoked = await executeExtraSystemCommand('passo-session-revoquer', [login.value.token], { root });
    assert.equal(revoked.value, true);
    const after = await executeExtraSystemCommand('passo-session-verifier', [login.value.token], { root });
    assert.equal(after.value, null);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Bridge : changement de mot de passe et purge des sessions', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-passo-chg-'));
  try {
    await executeExtraSystemCommand('passo-utilisateur-enregistrer', ['dora', 'MonSecretFort2026!'], { root });
    const login = await executeExtraSystemCommand('passo-authentifier', ['dora', 'MonSecretFort2026!'], { root });
    const bad = await executeExtraSystemCommand('passo-mot-de-passe-changer', ['dora', 'mauvais', 'NouveauSecretFort2027!'], { root });
    assert.equal(bad.value.ok, false);
    const ok = await executeExtraSystemCommand('passo-mot-de-passe-changer', ['dora', 'MonSecretFort2026!', 'NouveauSecretFort2027!'], { root });
    assert.equal(ok.value.ok, true);
    assert.equal((await executeExtraSystemCommand('passo-session-verifier', [login.value.token], { root })).value, null);
    assert.equal((await executeExtraSystemCommand('passo-sessions-purger', [], { root })).value, 1);
    assert.equal((await executeExtraSystemCommand('passo-authentifier', ['dora', 'NouveauSecretFort2027!'], { root })).value.ok, true);
  } finally { await rm(root, { recursive: true, force: true }); }
});
