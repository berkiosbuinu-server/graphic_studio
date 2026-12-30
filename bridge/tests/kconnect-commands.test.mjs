import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executeSystemCommand, SYSTEM_COMMANDS } from '../system-commands.mjs';
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from '../system-command-registry.mjs';
import { authorizeSystemCommand } from '../system-command-policy.mjs';
import { KCONNECT_COMMANDS } from '../kconnect-commands.mjs';
import { getKPartageRuntime, resetKPartageRuntime } from '../kpartage-commands.mjs';

test('les commandes KConnect sont actives et décrites (domaine connexion, 4 langues)', () => {
  assert.equal(KCONNECT_COMMANDS.length, 14);
  for (const id of KCONNECT_COMMANDS) {
    assert.ok(SYSTEM_COMMANDS.includes(id));
    const c = resolveSystemCommand(id);
    assert.equal(c.domain, 'connexion'); assert.match(c.permission, /^connect\.(read|manage)$/);
    for (const l of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[l]);
  }
  assert.equal(SYSTEM_COMMAND_REGISTRY.length, SYSTEM_COMMANDS.length);
});

test('la politique exige connect.manage pour ouvrir un port d\'écoute', () => {
  assert.equal(authorizeSystemCommand('connect-demarrer', ['connect.read', 'share.manage']).requiredPermission, 'connect.manage');
  assert.equal(authorizeSystemCommand('connect-etat', ['connect.read']).ok, true);
  assert.equal(authorizeSystemCommand('connect-appairer', []).status, 403);
});

test('Bridge : deux appareils se découvrent, s\'appairent et partagent via les commandes', async () => {
  const roots = [await mkdtemp(path.join(os.tmpdir(), 'bk-a-')), await mkdtemp(path.join(os.tmpdir(), 'bk-b-'))];
  const home = await mkdtemp(path.join(os.tmpdir(), 'bk-home-'));
  const opts = { kpartageHome: home };
  const cible = [[], []];
  roots.forEach((r, i) => { getKPartageRuntime(r, opts).kconnectOptions = { cibles: cible[i], intervalMs: 40 }; });
  const call = (i) => async (cmd, ...args) => (await executeSystemCommand(cmd, args, { root: roots[i], ...opts })).value;
  const [A, B] = [call(0), call(1)];
  try {
    const a = await A('connect-demarrer', { port: 0, udp: 0, visible: true });
    const b = await B('connect-demarrer', { port: 0, udp: 0, visible: true });
    cible[0].push({ adresse: '127.0.0.1', port: b.udp }); cible[1].push({ adresse: '127.0.0.1', port: a.udp });
    const idB = (await B('partage-identite')).id, idA = (await A('partage-identite')).id;
    await B('connect-appairage-ouvrir', 60);
    const voisins = await A('connect-rechercher', 200);
    assert.ok(voisins.some((v) => v.id === idB));
    const surA = await A('connect-appairer', idB);
    const surB = await B('partage-appareil-lire', idA);
    assert.equal(surA.codeAppairage, surB.codeAppairage);
    assert.equal((await A('partage-appareil-confirmer', idB, surB.codeAppairage)).verifie, true);
    assert.equal((await B('partage-appareil-confirmer', idA, surA.codeAppairage)).verifie, true);
    await B('partage-reception-activer', 'favoris');
    await B('partage-favori-ajouter', idA);
    const t = await A('partage-element-texte', 'via le Bridge');
    const o = await A('partage-offre-creer', [t], { vers: idB });
    assert.equal((await A('partage-offre-envoyer', o.id)).livree, true);
    const [recu] = await B('partage-recu-lister', 'en-attente');
    assert.equal((await B('partage-recu-textes', recu.id))[0].contenu, 'via le Bridge');
    await B('partage-recu-accepter', recu.id);
    let st; for (let i = 0; i < 100 && st !== 'terminee'; i++) { await new Promise((r) => setTimeout(r, 20)); st = (await A('partage-offre-lire', o.id)).statut; }
    assert.equal(st, 'terminee');
  } finally {
    await A('connect-arreter').catch(() => {}); await B('connect-arreter').catch(() => {});
    roots.forEach(resetKPartageRuntime);
    for (const d of [...roots, home]) await rm(d, { recursive: true, force: true });
  }
});
