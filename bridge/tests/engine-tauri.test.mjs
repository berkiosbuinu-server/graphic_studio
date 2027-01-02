import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { appIdentifier, buildSteps, buildWithTauriEngine, crateName, toolchainProblem, SUPPORTED_TARGETS } from '../engines/tauri/index.mjs';

const project = { name: 'Calculatrice scientifique (maquette)', appVersion: '1.0.0', interfaces: [] };

async function fixture(run) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bk-tauri-'));
  const dist = path.join(dir, 'player'); await mkdir(dist);
  await writeFile(path.join(dist, 'index.html'), '<html><head></head><body></body></html>');
  const deps = { resolvePlayer: async () => ({ ok: true, dist }) };
  try { await run(dir, deps); } finally { await rm(dir, { recursive: true, force: true }); }
}

test('noms sûrs pour Cargo et Android', () => {
  assert.equal(crateName('Éditeur 3D !'), 'editeur-3d');
  assert.equal(crateName('2048'), 'app-2048');
  assert.equal(appIdentifier(project), 'com.berkios.apps.calculatricescientifiquemaquette');
  assert.equal(appIdentifier({ name: 'x', androidPackageId: 'com.exemple.app' }), 'com.exemple.app');
});

test('chaque cible native reçoit un projet Tauri qui embarque le lecteur', async () => {
  await fixture(async (dir, deps) => {
    for (const target of SUPPORTED_TARGETS.filter((t) => t !== 'web')) {
      const r = await buildWithTauriEngine({ project, envelope: {}, outputDir: dir, target, deps: { ...deps, toolchainProblem: async () => 'absent' } });
      assert.equal(r.ok, true); assert.equal(r.compiled, false);
      const conf = JSON.parse(await readFile(path.join(r.outputDirectory, 'src-tauri', 'tauri.conf.json'), 'utf8'));
      assert.equal(conf.build.frontendDist, '../dist');
      assert.match(await readFile(path.join(r.outputDirectory, 'dist', 'index.html'), 'utf8'), /berkios-player\.js/);
      await access(path.join(r.outputDirectory, 'app-icon.png'));
    }
  });
});

test('la cible web est le lecteur statique, sans Tauri', async () => {
  await fixture(async (dir, deps) => {
    const r = await buildWithTauriEngine({ project, envelope: {}, outputDir: dir, target: 'web', deps });
    await access(path.join(r.webDirectory, 'berkios-player.js'));
    await assert.rejects(access(path.join(r.outputDirectory, 'src-tauri')));
  });
});

test('compilation : ordre des commandes, échec signalé', async () => {
  assert.deepEqual(buildSteps('android-apk', 'debug').map((a) => a.slice(1).join(' ')), ['android init --ci', 'icon app-icon.png', 'android build --apk --debug']);
  await fixture(async (dir, deps) => {
    const r = await buildWithTauriEngine({ project, envelope: {}, outputDir: dir, target: 'linux', deps: { ...deps, toolchainProblem: async () => null, run: async () => ({ ok: false, output: 'boum' }) } });
    assert.equal(r.ok, false); assert.equal(r.error, 'engine_tauri_build_failed');
  });
});

test('chaîne d’outils : système hôte, CLI et variables Android', async () => {
  const ok = async () => ({ ok: true });
  assert.match(await toolchainProblem('macos', { platform: 'win32', run: ok }), /macOS/);
  assert.match(await toolchainProblem('windows', { platform: 'win32', run: async () => ({ ok: false }) }), /tauri-cli/);
  assert.match(await toolchainProblem('android-apk', { platform: 'win32', run: ok, env: {} }), /NDK_HOME/);
  assert.equal(await toolchainProblem('windows', { platform: 'win32', run: ok }), null);
});
