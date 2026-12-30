import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executeSystemCommand, SYSTEM_COMMANDS } from '../system-commands.mjs';
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from '../system-command-registry.mjs';
import { authorizeSystemCommand } from '../system-command-policy.mjs';
import { FTPLAB_COMMANDS, resetFtpLab } from '../ftplab-commands.mjs';
import { startMockFtp } from '../../libraries-repo/ftplab/test/helpers/mock-ftp-server.mjs';

test('les commandes ftpLab sont actives et décrites (domaine ftp, 4 langues)', () => {
  assert.equal(FTPLAB_COMMANDS.length, 19);
  for (const id of FTPLAB_COMMANDS) {
    assert.ok(SYSTEM_COMMANDS.includes(id));
    const c = resolveSystemCommand(id);
    assert.equal(c.domain, 'ftp'); assert.match(c.permission, /^ftp\.(connect|read|write)$/);
    for (const l of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[l]);
  }
  assert.equal(SYSTEM_COMMAND_REGISTRY.length, SYSTEM_COMMANDS.length);
});

test('la politique sépare connexion, lecture et écriture', () => {
  assert.equal(authorizeSystemCommand('ftp-connecter', ['ftp.read', 'ftp.write']).requiredPermission, 'ftp.connect');
  assert.equal(authorizeSystemCommand('ftp-lister', ['ftp.read']).ok, true);
  assert.equal(authorizeSystemCommand('ftp-televerser', ['ftp.connect', 'ftp.read']).requiredPermission, 'ftp.write');
  assert.equal(authorizeSystemCommand('ftp-supprimer', []).status, 403);
});

test('Bridge : session FTP, téléchargement et envoi confinés au dossier système', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bk-ftp-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'bk-out-'));
  const srv = await startMockFtp({ files: { '/lisez.txt': 'depuis le serveur' } });
  const run = (cmd, ...args) => executeSystemCommand(cmd, args, { root, allowPrivateNetwork: true }).then((r) => r.value);
  try {
    const s = await run('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    assert.equal((await run('ftp-telecharger', s.session, 'lisez.txt', 'recu.txt')).octets, 17);
    assert.equal(await readFile(path.join(root, 'recu.txt'), 'utf8'), 'depuis le serveur');
    await writeFile(path.join(root, 'envoi.txt'), 'depuis le bridge');
    await run('ftp-televerser', s.session, 'envoi.txt', 'envoi.txt');
    assert.equal(srv.files.get('/envoi.txt').data.toString(), 'depuis le bridge');
    // évasions locales
    await assert.rejects(run('ftp-telecharger', s.session, 'lisez.txt', '../evasion.txt'), { code: 'path_outside_root' });
    await assert.rejects(run('ftp-televerser', s.session, '../secret.txt', 'x.txt'), { code: 'path_outside_root' });
    await writeFile(path.join(outside, 'prive.txt'), 'confidentiel');
    await symlink(outside, path.join(root, 'lien'));
    await assert.rejects(run('ftp-televerser', s.session, 'lien/prive.txt', 'vol.txt'), { code: 'path_outside_root' });
    await assert.rejects(run('ftp-telecharger', s.session, 'lisez.txt', 'lien/depose.txt'), { code: 'path_outside_root' });
    assert.ok(!srv.files.has('/vol.txt'));
    await run('ftp-deconnecter', s.session);
  } finally { await resetFtpLab(root); await srv.close(); for (const d of [root, outside]) await rm(d, { recursive: true, force: true }); }
});

test('Bridge : adresse privée refusée sans autorisation explicite', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bk-ftp-'));
  const srv = await startMockFtp();
  try {
    await assert.rejects(executeSystemCommand('ftp-connecter', ['127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' }], { root }), { code: 'adresse_privee_refusee' });
  } finally { await resetFtpLab(root); await srv.close(); await rm(root, { recursive: true, force: true }); }
});
