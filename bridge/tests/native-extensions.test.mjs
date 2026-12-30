import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fetchNativeExtensionCatalog, installNativeExtension, listInstalledNativeExtensions, loadExtensionRegistry, removeNativeExtension, validateExtensionManifest } from '../extensions.mjs';
import { generateFlutterProject } from '../generator.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');

async function withServer(files, run) {
  const server = http.createServer((req, res) => {
    if (!(req.url in files)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': req.url.endsWith('.json') ? 'application/json' : 'text/plain' }); res.end(files[req.url]);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await run(base); } finally { await new Promise(resolve => server.close(resolve)); }
}

const manifest = {
  format: 'berkios-extension/1', id: 'demo.native', version: '1.0.0', type: 'native-component', title: 'Demo native',
  targets: { flutter: { widgetTypes: ['demo-native'], componentIds: [], dependencies: {}, dartImports: [], dartAdapterFile: 'flutter/adapter.dart', renderers: [{ widgetTypes: ['demo-native'], constructor: 'DemoExtensionWidget' }] } }
};
const adapter = 'class DemoExtensionWidget extends StatelessWidget { const DemoExtensionWidget({super.key}); @override Widget build(BuildContext context) => const Text("demo"); }';

test('native extension catalogue installs verified files and discovers extension in registry', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'berkios-native-ext-'));
  const manifestBytes = JSON.stringify(manifest);
  const files = {
    '/index.json': JSON.stringify({ extensions: [{ id: manifest.id, version: manifest.version, title: manifest.title, manifestUrl: '/demo/berkios-extension.json', manifestSha256: hash(manifestBytes), files: [{ path: 'flutter/adapter.dart', url: '/demo/adapter.dart', sha256: hash(adapter) }] }] }),
    '/demo/berkios-extension.json': manifestBytes,
    '/demo/adapter.dart': adapter,
  };
  try {
    await withServer(files, async base => {
      const catalog = await fetchNativeExtensionCatalog({ url: `${base}/index.json` });
      const installed = await installNativeExtension(manifest.id, { catalog, home });
      assert.equal(installed.installed, true);
      const listed = await listInstalledNativeExtensions({ home });
      assert.deepEqual(listed.map(x => x.id), [manifest.id]);
      const registry = await loadExtensionRegistry({ root: path.join(home, 'empty-bundled'), installedRoot: home });
      assert.ok(registry.some(x => x.id === manifest.id));
    });
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('le générateur charge une extension installée et inscrit son empreinte dans berkios.lock', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'berkios-native-ext-generate-'));
  const oldHome = process.env.BERKIOS_NATIVE_EXTENSIONS_HOME;
  try {
    process.env.BERKIOS_NATIVE_EXTENSIONS_HOME = home;
    const extensionDir = path.join(home, manifest.id);
    await mkdir(path.join(extensionDir, 'flutter'), { recursive: true });
    await writeFile(path.join(extensionDir, 'berkios-extension.json'), JSON.stringify(manifest));
    await writeFile(path.join(extensionDir, 'flutter', 'adapter.dart'), adapter);
    const output = await mkdtemp(path.join(os.tmpdir(), 'berkios-native-project-'));
    try {
      const project = { schemaVersion: '1.2', mode: 'standalone', name: 'Native extension test', targets: ['windows'], widgets: [{ id: 'demo', type: 'demo-native', x: 0, y: 0, width: 100, height: 40 }] };
      await generateFlutterProject(project, output);
      const main = await readFile(path.join(output, 'lib', 'main.dart'), 'utf8');
      const lock = JSON.parse(await readFile(path.join(output, 'berkios.lock'), 'utf8'));
      assert.match(main, /class DemoExtensionWidget/);
      assert.equal(lock.extensions[0].id, manifest.id);
      assert.equal(lock.extensions[0].sha256, hash(JSON.stringify(manifest)));
    } finally { await rm(output, { recursive: true, force: true }); }
  } finally {
    if (oldHome === undefined) delete process.env.BERKIOS_NATIVE_EXTENSIONS_HOME;
    else process.env.BERKIOS_NATIVE_EXTENSIONS_HOME = oldHome;
    await rm(home, { recursive: true, force: true });
  }
});

test('refuse unverified adapter and incompatible Studio version', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'berkios-native-ext-bad-'));
  const manifestBytes = JSON.stringify(manifest);
  const files = {
    '/index.json': JSON.stringify({ extensions: [{ id: manifest.id, version: manifest.version, manifestUrl: '/manifest.json', manifestSha256: hash(manifestBytes), minStudioVersion: '99.0.0', files: [{ path: 'flutter/adapter.dart', url: '/adapter.dart', sha256: hash('different') }] }] }),
    '/manifest.json': manifestBytes,
    '/adapter.dart': adapter,
  };
  try {
    await withServer(files, async base => {
      const catalog = await fetchNativeExtensionCatalog({ url: `${base}/index.json`, studioVersion: '0.7.81' });
      await assert.rejects(installNativeExtension(manifest.id, { catalog, home, studioVersion: '0.7.81' }), { code: 'incompatible_studio' });
      catalog.extensions[0].minStudioVersion = undefined;
      await assert.rejects(installNativeExtension(manifest.id, { catalog, home, studioVersion: '0.7.81' }), { code: 'checksum_mismatch' });
    });
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('refuse traversal paths and malformed manifests', () => {
  assert.equal(validateExtensionManifest({ ...manifest, id: '../bad' }).ok, false);
});

test('remove installed native extension', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'berkios-native-ext-remove-'));
  try {
    await mkdir(path.join(home, manifest.id), { recursive: true });
    await writeFile(path.join(home, manifest.id, 'berkios-extension.json'), JSON.stringify(manifest));
    assert.deepEqual(await removeNativeExtension(manifest.id, { home }), { removed: true, id: manifest.id });
    assert.deepEqual(await listInstalledNativeExtensions({ home }), []);
  } finally { await rm(home, { recursive: true, force: true }); }
});
