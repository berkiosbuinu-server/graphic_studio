import test from 'node:test';
import assert from 'node:assert/strict';
import passo from '../src/index.mjs';

test('PBKDF2 hash and verify', async () => {
  const hash = await passo.hacher('correct horse battery staple', { algorithm: 'pbkdf2-hmac-sha256', params: { iterations: 100000 } });
  assert.equal(await passo.verifier('correct horse battery staple', hash), true);
  assert.equal(await passo.verifier('wrong password', hash), false);
  assert.equal(passo.validerEmpreinte(hash), true);
});
test('different salts produce different hashes', async () => {
  const a = await passo.hacher('same password', { algorithm: 'pbkdf2-hmac-sha256', params: { iterations: 100000 } });
  const b = await passo.hacher('same password', { algorithm: 'pbkdf2-hmac-sha256', params: { iterations: 100000 } });
  assert.notEqual(a, b);
});
test('rejects empty password and malformed hashes', async () => {
  await assert.rejects(() => passo.hacher(''));
  assert.equal(passo.validerEmpreinte('sha256:abc'), false);
  assert.equal(await passo.verifierSansErreur('x', 'not-an-hash'), false);
});


test('rejects malicious PBKDF2 parameters before expensive work', async () => {
  const payload = Buffer.from(JSON.stringify({ iterations: 999999999, digest: 'sha256', keyLength: 32 })).toString('base64url');
  const salt = Buffer.alloc(16, 1).toString('base64url');
  const hash = Buffer.alloc(32, 1).toString('base64url');
  const forged = `$passo$pbkdf2-sha256$${payload}$${salt}$${hash}`;
  assert.equal(passo.validerEmpreinte(forged), false);
  await assert.rejects(() => passo.verifier('some password', forged));
});
