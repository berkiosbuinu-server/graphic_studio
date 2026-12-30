import test from 'node:test';
import assert from 'node:assert/strict';
import { BerkiosSystemClient } from '../system-command-client.mjs';

test('client Bridge envoie le jeton et les permissions explicites', async () => {
  let captured;
  const client = new BerkiosSystemClient({ token: 'test-token', permissions: ['workspace.read'], fetchImpl: async (url, options) => {
    captured = { url, options };
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { value: ['a.txt'] } }) };
  }});
  const result = await client.execute('disque-lire-lignes', ['a.txt']);
  assert.deepEqual(result, { value: ['a.txt'] });
  assert.equal(captured.options.headers.Authorization, 'Bearer test-token');
  assert.deepEqual(JSON.parse(captured.options.body).grantedPermissions, ['workspace.read']);
  assert.match(captured.url, /\/api\/system\/execute$/);
});
test('client transforme les refus Bridge en erreurs structurées', async () => {
  const client = new BerkiosSystemClient({ token: 'test-token', fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: 'permission_denied', message: 'Autorisation requise', requiredPermission: 'workspace.write' }) }) });
  await assert.rejects(client.execute('disque-creer-fichier', ['x.txt']), error => error.status === 403 && error.code === 'permission_denied' && error.requiredPermission === 'workspace.write');
});
test('client exige un jeton local', () => {
  assert.throws(() => new BerkiosSystemClient(), /jeton du Bridge/);
});
