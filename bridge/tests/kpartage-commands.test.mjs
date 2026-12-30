import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executeSystemCommand, SYSTEM_COMMANDS } from '../system-commands.mjs';
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from '../system-command-registry.mjs';
import { authorizeSystemCommand } from '../system-command-policy.mjs';
import { KPARTAGE_COMMANDS, resetKPartageRuntime } from '../kpartage-commands.mjs';

test('les commandes KPartage sont actives et décrites dans le registre (domaine partage)', () => {
  assert.ok(KPARTAGE_COMMANDS.length >= 30);
  for (const id of KPARTAGE_COMMANDS) {
    assert.ok(SYSTEM_COMMANDS.includes(id), `${id} non activée`);
    const c = resolveSystemCommand(id);
    assert.equal(c.domain, 'partage'); assert.match(c.permission, /^share\./);
    for (const l of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[l]);
  }
  assert.equal(SYSTEM_COMMAND_REGISTRY.length, SYSTEM_COMMANDS.length);
});

test('la politique exige la permission share.* dédiée', () => {
  assert.equal(authorizeSystemCommand('partage-etat', []).status, 403);
  assert.equal(authorizeSystemCommand('partage-etat', ['share.read']).ok, true);
  assert.equal(authorizeSystemCommand('partage-offre-envoyer', ['share.read']).requiredPermission, 'share.send');
  assert.equal(authorizeSystemCommand('partage-simulation-creer', ['share.send', 'share.manage']).requiredPermission, 'share.simulate');
});

test('Bridge : parcours de partage de bout en bout, état hors du workspace', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-kp-root-'));
  const home = await mkdtemp(path.join(os.tmpdir(), 'berkios-kp-home-'));
  const options = { kpartageHome: home };
  const call = async (cmd, ...args) => (await executeSystemCommand(cmd, args, { root, ...options })).value;
  try {
    const sim = await call('partage-simulation-creer', 'Mobile de test');
    await writeFile(path.join(root, 'notes.txt'), 'à partager');
    const f = await call('partage-element-fichier', 'notes.txt');
    const offre = await call('partage-offre-creer', [f], { vers: sim.id });
    const sent = await call('partage-offre-envoyer', offre.id);
    assert.equal(sent.livree, true);
    let o;
    for (let i = 0; i < 100 && o?.statut !== 'terminee'; i++) { await new Promise((r) => setTimeout(r, 10)); o = await call('partage-offre-lire', offre.id); }
    assert.equal(o.statut, 'terminee');
    // Aucun fichier d'état ni clé dans le workspace.
    assert.deepEqual((await readdir(root)).sort(), ['notes.txt']);
    assert.ok((await readdir(home)).length === 1);
    // Une instance neuve (redémarrage du Bridge) retrouve l'identité et les appareils.
    const id = (await call('partage-identite')).id;
    resetKPartageRuntime(root);
    assert.equal((await call('partage-identite')).id, id);
    assert.equal((await call('partage-appareils-lister')).length, 1);
    // Confinement : pas de sortie du workspace.
    await assert.rejects(() => call('partage-element-fichier', '../secret'), (e) => e.code === 'chemin_hors_workspace');
  } finally {
    resetKPartageRuntime(root);
    await rm(root, { recursive: true, force: true }); await rm(home, { recursive: true, force: true });
  }
});
