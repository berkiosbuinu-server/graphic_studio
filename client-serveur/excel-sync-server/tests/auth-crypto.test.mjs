import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken, sha256 } from '../src/modules/auth/crypto.mjs';

test('mot de passe scrypt : vérification et rejet', async () => {
  const hash = await hashPassword('UnePhraseDePasseTresSolide!2026');
  assert.match(hash, /^scrypt\$/);
  assert.equal(await verifyPassword('UnePhraseDePasseTresSolide!2026', hash), true);
  assert.equal(await verifyPassword('mauvais-mot-de-passe', hash), false);
});

test('JWT HS256 valide et expiré/rejeté', () => {
  const config = { jwtSecret: 'secret-de-test-qui-depasse-trente-deux-caracteres', accessTokenTtlSeconds: 900 };
  const token = signAccessToken({ id: 'user-123', email: 'test@example.com' }, config);
  assert.equal(verifyAccessToken(token, config).sub, 'user-123');
  assert.throws(() => verifyAccessToken(`${token.slice(0,-1)}x`, config));
});

test('empreinte SHA-256 déterministe', () => assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
