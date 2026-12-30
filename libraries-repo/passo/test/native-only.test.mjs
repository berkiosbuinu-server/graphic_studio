import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import passo from '../src/index.mjs';
import PassoAuthStore from '../src/auth-store.mjs';

test('Passo ne propose que PBKDF2-HMAC-SHA256', async () => {
  assert.deepEqual(passo.algorithmes(), ['pbkdf2-hmac-sha256']);
  const hash = await passo.hacher('secret-test-123');
  assert.match(hash, /^\$passo\$pbkdf2-sha256\$/);
  assert.equal(await passo.verifier('secret-test-123', hash), true);
  assert.equal(await passo.verifier('autre-secret', hash), false);
  assert.equal(passo.inspecter(hash).algorithme, 'pbkdf2-hmac-sha256');
  await assert.rejects(() => passo.hacher('secret-test-123', { algorithm: 'argon2id' }), /uniquement PBKDF2/);
});

test('authentification et sessions SQLite', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'passo-native-'));
  const db = path.join(dir, 'auth.sqlite');
  const auth = new PassoAuthStore({ filename: db });
  try {
    await auth.enregistrer('admin', 'MonSecretFort2026!');
    const login = await auth.authentifier('admin', 'MonSecretFort2026!');
    assert.equal(login.ok, true);
    assert.equal(auth.verifierSession(login.token).utilisateur, 'admin');
    assert.equal(auth.revoquerSession(login.token), true);
    assert.equal(auth.verifierSession(login.token), null);
    assert.equal((await auth.authentifier('admin', 'mauvais-mot-de-passe')).ok, false);
  } finally { auth.fermer(); rmSync(dir, { recursive: true, force: true }); }
});
