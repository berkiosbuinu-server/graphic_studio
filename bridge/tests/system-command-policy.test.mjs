import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeSystemCommand } from '../system-command-policy.mjs';

test('refuse une commande système si le consentement n’accorde pas la permission requise', () => {
  const result = authorizeSystemCommand('disque-lire-lignes', []);
  assert.equal(result.ok, false);
  assert.equal(result.status, 403);
  assert.equal(result.requiredPermission, 'workspace.read');
});
test('autorise uniquement si la permission exacte est explicitement accordée', () => {
  assert.equal(authorizeSystemCommand('disque-lire-lignes', ['workspace.read']).ok, true);
  assert.equal(authorizeSystemCommand('disque-supprimer-fichier', ['workspace.read']).status, 403);
});
test('rejette les permissions mal formées et les commandes inconnues', () => {
  assert.equal(authorizeSystemCommand('disque-lire-lignes', 'workspace.read').error, 'invalid_permissions');
  assert.equal(authorizeSystemCommand('commande-inconnue', []).status, 404);
});
