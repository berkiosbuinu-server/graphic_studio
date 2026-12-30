import test from 'node:test';
import assert from 'node:assert/strict';
import { berkrypt } from '../src/index.mjs';

test('hashpw/checkpw round trip compatible bcrypt', async () => {
  const salt = berkrypt.gensalt(4);
  assert.match(salt, /^\$2b\$04\$/);
  const hash = await berkrypt.hashpw('mot de passe', salt);
  assert.match(hash, /^\$2b\$04\$/);
  assert.equal(await berkrypt.checkpw('mot de passe', hash), true);
  assert.equal(await berkrypt.checkpw('autre mot de passe', hash), false);
});
test('coût et validation', async () => {
  const hash = await berkrypt.hash('test', 4);
  assert.equal(berkrypt.validateHash(hash), true);
  assert.equal(berkrypt.getRounds(hash), 4);
  assert.equal(berkrypt.needsRehash(hash, 12), true);
  assert.equal(berkrypt.needsRehash(hash, 4), false);
});
test('refuse coûts et mots de passe hors limites', async () => {
  assert.throws(() => berkrypt.gensalt(3), /coût/);
  assert.throws(() => berkrypt.gensalt(16), /coût/);
  await assert.rejects(() => berkrypt.hash('x'.repeat(73)), /72 octets/);
});
