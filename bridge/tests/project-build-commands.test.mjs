import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { executeSystemCommand } from '../system-commands.mjs';
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from '../system-command-registry.mjs';
import { authorizeSystemCommand } from '../system-command-policy.mjs';
import { PROJECT_BUILD_COMMANDS, satisfiesRange } from '../project-build-commands.mjs';

let root;
test.beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'berkios-projet-')); });
test.afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const run = (command, args = [], options = {}) => executeSystemCommand(command, args, { root, ...options });
const write = async (rel, content) => { const file = path.join(root, rel); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content); };
const read = (rel) => readFile(path.join(root, rel), 'utf8');
const rejects = (promise, code) => assert.rejects(promise, (e) => { assert.equal(e.code, code, e.message); return true; });

test('registre : 22 commandes déclarées, permissions dédiées, aucune accordée par défaut', async () => {
  assert.equal(PROJECT_BUILD_COMMANDS.length, 22);
  for (const id of PROJECT_BUILD_COMMANDS) {
    const command = resolveSystemCommand(id);
    assert.ok(command, id);
    for (const lang of ['fr', 'en', 'es', 'sw']) assert.ok(command.labels[lang], `${id} ${lang}`);
  }
  const ids = SYSTEM_COMMAND_REGISTRY.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(authorizeSystemCommand('paquet-installer', ['project.read']).status, 403);
  assert.equal(authorizeSystemCommand('publier-application', ['app.publish']).ok, true);
  assert.equal(authorizeSystemCommand('migration-schema', ['sql.read']).requiredPermission, 'sql.migrate');
});

// ── Versions ──
test('version-actuelle lit les sources et signale les incohérences', async () => {
  await assert.rejects(run('version-actuelle'), (e) => e.code === 'version_not_found');
  await write('package.json', JSON.stringify({ name: 'x', version: '1.2.3' }));
  await write('project.json', JSON.stringify({ appVersion: '1.2.3' }));
  const ok = await run('version-actuelle');
  assert.equal(ok.value, '1.2.3'); assert.equal(ok.coherent, true); assert.equal(ok.source, 'project.json');
  await write('VERSION.txt', '1.2.4\n');
  assert.equal((await run('version-actuelle')).coherent, false);
  assert.equal((await run('version-actuelle', ['package.json'])).value, '1.2.3');
  await rejects(run('version-actuelle', ['../etc/passwd']), 'invalid_argument');
});

test('version-incrementer met à jour tous les fichiers en conservant le format', async () => {
  await write('package.json', `{\n\t"name": "x",\n\t"version": "1.2.3"\n}\n`);
  await write('project.json', JSON.stringify({ appVersion: '1.2.3', name: 'demo' }, null, 2));
  await write('VERSION.txt', '1.2.3\n');
  assert.equal((await run('version-incrementer', ['correctif'])).value, '1.2.4');
  assert.equal((await run('version-incrementer', ['minor'])).value, '1.3.0');
  const major = await run('version-incrementer', ['majeur']);
  assert.deepEqual([major.value, major.ancienne], ['2.0.0', '1.3.0']);
  assert.match(await read('package.json'), /^\{\n\t"name"/);
  assert.equal((await read('VERSION.txt')).trim(), '2.0.0');
  assert.equal(JSON.parse(await read('project.json')).appVersion, '2.0.0');
  assert.equal((await run('version-incrementer', ['mineur', 'beta'])).value, '2.1.0-beta.1');
  assert.equal((await run('version-incrementer', ['prerelease'])).value, '2.1.0-beta.2');
  assert.equal((await run('version-incrementer', ['correctif'])).value, '2.1.1');
  await rejects(run('version-incrementer', ['prerelease']), 'invalid_argument');
  await rejects(run('version-incrementer', ['gigantesque']), 'invalid_argument');
  await write('VERSION.txt', '9.9.9\n');
  await rejects(run('version-incrementer', ['correctif']), 'version_mismatch');
});

// ── Build ──
test('build-configurer : profils, alias, garde-fous prod', async () => {
  const dev = await run('build-configurer', ['developpement']);
  assert.equal(dev.value, 'dev'); assert.equal(dev.config.debug, true);
  const prod = await run('build-configurer', ['production', { apiUrl: 'https://api.exemple.cd', target: 'android' }]);
  assert.equal(prod.config.debug, false); assert.equal(prod.config.obfuscate, true); assert.equal(prod.config.target, 'android');
  const saved = JSON.parse(await read('.berkios/build.json'));
  assert.equal(saved.actif, 'prod'); assert.ok(saved.profils.dev && saved.profils.prod);
  assert.equal((await run('build-configurer', ['staging', '{"minify":"non"}'])).config.minify, false);
  await rejects(run('build-configurer', ['prod', { debug: true }]), 'unsafe_profile');
  await rejects(run('build-configurer', ['prod', { apiUrl: 'http://api.exemple.cd' }]), 'unsafe_profile');
  await rejects(run('build-configurer', ['prod', { apiUrl: 'https://u:p@api.exemple.cd' }]), 'invalid_argument');
  await rejects(run('build-configurer', ['dev', { shell: 'rm -rf /' }]), 'invalid_argument');
  await rejects(run('build-configurer', ['dev', { outputDir: '../dehors' }]), 'path_outside_root');
  await rejects(run('build-configurer', ['qa']), 'invalid_argument');
});

// ── .env ──
test('variables .env : lire, lister, ajouter, modifier, éditer, supprimer', async () => {
  await write('.env', '# commentaire\nAPI_URL=https://x.cd\nexport MODE=dev # inline\nAPI_TOKEN="abc def"\n');
  assert.equal((await run('variable-environnement-lire', ['API_URL'])).value, 'https://x.cd');
  assert.equal((await run('variable-environnement-lire', ['MODE'])).value, 'dev');
  const token = await run('variable-environnement-lire', ['API_TOKEN']);
  assert.equal(token.value, '********'); assert.equal(token.sensible, true);
  assert.equal((await run('variable-environnement-lire', ['API_TOKEN'], { revealSensitiveEnv: true })).value, 'abc def');
  assert.equal((await run('variable-environnement-lire', ['ABSENTE'])).existe, false);
  const list = await run('variable-environnement-lister');
  assert.deepEqual(list.value.map((v) => v.nom), ['API_URL', 'MODE', 'API_TOKEN']);
  assert.equal(JSON.stringify(list).includes('abc def'), false);

  assert.equal((await run('variable-environnement-ajouter', ['LANGUE', 'fr'])).action, 'ajoutee');
  await rejects(run('variable-environnement-ajouter', ['LANGUE', 'en']), 'env_exists');
  assert.equal((await run('variable-environnement-modifier', ['LANGUE', 'en'])).action, 'modifiee');
  await rejects(run('variable-environnement-modifier', ['INCONNUE', '1']), 'env_not_found');
  assert.equal((await run('variable-environnement-editer', ['NOUVELLE', 'a b #c'])).action, 'ajoutee');
  assert.equal((await run('variable-environnement-editer', ['NOUVELLE', 'z'])).action, 'modifiee');
  assert.equal((await run('variable-environnement-editer', ['TIMEOUT', 30])).action, 'ajoutee');
  assert.equal((await run('variable-environnement-supprimer', ['MODE'])).action, 'supprimee');
  await rejects(run('variable-environnement-supprimer', ['MODE']), 'env_not_found');

  const text = await read('.env');
  assert.match(text, /^# commentaire\n/); // commentaires et ordre conservés
  assert.match(text, /^API_TOKEN="abc def"$/m);
  assert.match(text, /^LANGUE=en$/m);
  assert.match(text, /^TIMEOUT=30$/m);
  assert.doesNotMatch(text, /MODE=/);
  const edited = await run('variable-environnement-editer', ['API_TOKEN', 'nouveau secret']);
  assert.equal(JSON.stringify(edited).includes('nouveau secret'), false);
});

test('variables .env : fichiers de profil, validation et fin de ligne Windows', async () => {
  await write('.env.production', 'A=1\r\nB=2\r\n');
  await run('variable-environnement-editer', ['C', '3', '.env.production']);
  assert.equal(await read('.env.production'), 'A=1\r\nB=2\r\nC=3\r\n');
  assert.equal((await run('variable-environnement-lire', ['B', '.env.production'])).value, '2');
  await run('variable-environnement-ajouter', ['SEUL', 'x']); // crée .env s'il n'existe pas
  assert.equal(await read('.env'), 'SEUL=x\n');
  await rejects(run('variable-environnement-lire', ['A', '../.env']), 'invalid_argument');
  await rejects(run('variable-environnement-lire', ['A', 'config.json']), 'invalid_argument');
  await rejects(run('variable-environnement-editer', ['1ABC', 'x']), 'invalid_env_name');
  await rejects(run('variable-environnement-editer', ['A B', 'x']), 'invalid_env_name');
  await rejects(run('variable-environnement-editer', ['OK', 'a\0b']), 'invalid_argument');
  await rejects(run('variable-environnement-modifier', ['A', '1', '.env.absent']), 'env_file_not_found');
  await rejects(run('variable-environnement-lister', ['.env.absent']), 'env_file_not_found');
  // valeurs avec guillemets / retours à la ligne : aller-retour sans perte
  await run('variable-environnement-editer', ['MSG', 'dit "oui"\nligne2']);
  assert.equal((await run('variable-environnement-lire', ['MSG'])).value, 'dit "oui"\nligne2');
});

test('variables .env : écritures concurrentes sans perte', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => run('variable-environnement-editer', [`VAR_${i}`, String(i)])));
  assert.equal((await run('variable-environnement-lister')).value.length, 20);
});

// ── Feature flags ──
test('feature flags : activer, vérifier, désactiver, lister', async () => {
  assert.deepEqual(await run('feature-flag-verifier', ['nouveau-menu']), { value: false, existe: false, description: null });
  assert.equal((await run('feature-flag-activer', ['Nouveau-Menu', 'Menu latéral'])).cree, true);
  const flag = await run('feature-flag-verifier', ['nouveau-menu']);
  assert.equal(flag.value, true); assert.equal(flag.description, 'Menu latéral');
  assert.equal((await run('feature-flag-desactiver', ['nouveau-menu'])).value, false);
  assert.equal((await run('feature-flag-verifier', ['nouveau-menu'])).value, false);
  assert.equal((await run('feature-flag-activer', ['nouveau-menu'])).cree, false);
  assert.equal((await run('feature-flag-lister')).value[0].description, 'Menu latéral');
  await rejects(run('feature-flag-desactiver', ['inconnu']), 'flag_not_found');
  await rejects(run('feature-flag-activer', ['../etc']), 'invalid_flag_name');
  await rejects(run('feature-flag-verifier', ['__proto__']), 'invalid_flag_name');
});

// ── Assets ──
test('asset-charger : formats, signature binaire, SVG dangereux, confinement', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
  await write('assets/logo.png', png);
  await write('assets/police.woff2', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(8)]));
  await write('assets/fausse.png', 'ceci n’est pas un PNG');
  await write('assets/ok.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>');
  await write('assets/mal.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  await write('assets/mal2.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>');
  const logo = await run('asset-charger', ['assets/logo.png']);
  assert.equal(logo.type, 'image'); assert.equal(logo.mime, 'image/png'); assert.equal(Buffer.from(logo.value, 'base64').equals(png), true); assert.match(logo.sha256, /^[0-9a-f]{64}$/);
  assert.equal((await run('asset-charger', ['assets/police.woff2'])).type, 'police');
  assert.equal((await run('asset-charger', ['assets/logo.png', 'icone'])).type, 'icone');
  assert.equal((await run('asset-charger', ['assets/ok.svg'])).mime, 'image/svg+xml');
  await rejects(run('asset-charger', ['assets/logo.png', 'police']), 'asset_type_mismatch');
  await rejects(run('asset-charger', ['assets/fausse.png']), 'asset_corrupt');
  await rejects(run('asset-charger', ['assets/mal.svg']), 'unsafe_svg');
  await rejects(run('asset-charger', ['assets/mal2.svg']), 'unsafe_svg');
  await rejects(run('asset-charger', ['assets/notes.txt']), 'asset_unsupported');
  await rejects(run('asset-charger', ['../secret.png']), 'path_outside_root');
  await write('assets/gros.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(5 * 1024 * 1024)]));
  await rejects(run('asset-charger', ['assets/gros.png']), 'file_too_large');
  await write('hors.png', png);
  await mkdir(path.join(root, 'lien'));
  await symlink(path.join(root, 'hors.png'), path.join(root, 'lien', 'cible.png'));
  await assert.rejects(run('asset-charger', ['lien/cible.png']), (e) => ['not_a_file', 'path_outside_root'].includes(e.code));
});

// ── Dépendances ──
const lockFor = (extra = {}) => JSON.stringify({
  lockfileVersion: 3,
  packages: {
    '': { dependencies: { express: '^4.18.0', lodash: '~4.17.0' }, devDependencies: { vitest: '^1.0.0' } },
    'node_modules/express': { version: '4.18.2', dependencies: { 'body-parser': '1.20.1', cookie: '0.5.0' } },
    'node_modules/body-parser': { version: '1.20.1', dependencies: { bytes: '3.1.2' } },
    'node_modules/cookie': { version: '0.5.0' },
    'node_modules/bytes': { version: '3.1.2' },
    'node_modules/lodash': { version: '4.17.21' },
    'node_modules/vitest': { version: '1.6.0' },
    'node_modules/express/node_modules/cookie': { version: '0.6.0' },
    ...extra,
  },
});
const pkgJson = (extra = {}) => JSON.stringify({ name: 'app', version: '1.0.0', dependencies: { express: '^4.18.0', lodash: '~4.17.0' }, devDependencies: { vitest: '^1.0.0' }, ...extra }, null, 2);

test('arbre-dependance : arbre résolu depuis le verrou, profondeur, dev, imbrication npm', async () => {
  await write('package.json', pkgJson());
  await write('package-lock.json', lockFor());
  const tree = await run('arbre-dependance', [{ depth: 3 }]);
  assert.equal(tree.gestionnaire, 'npm'); assert.equal(tree.verrou, true);
  assert.deepEqual(tree.value.map((n) => n.nom), ['express', 'lodash']);
  const express = tree.value[0];
  assert.equal(express.version, '4.18.2');
  assert.equal(express.dependances.find((d) => d.nom === 'cookie').version, '0.6.0'); // version imbriquée prioritaire
  assert.equal(express.dependances.find((d) => d.nom === 'body-parser').dependances[0].nom, 'bytes');
  assert.equal((await run('arbre-dependance', [{ depth: 1 }])).value[0].dependances.length, 0);
  assert.deepEqual((await run('arbre-dependance', ['{"inclureDev":true}'])).value.map((n) => n.nom), ['express', 'lodash', 'vitest']);
  await rejects(run('arbre-dependance', [{ depth: 99 }]), 'invalid_argument');
});

test('arbre-dependance : sans verrou et projet Flutter (pubspec.yaml)', async () => {
  await write('package.json', pkgJson());
  const noLock = await run('arbre-dependance');
  assert.equal(noLock.verrou, false); assert.equal(noLock.value[0].statut, 'verrou-absent');
  await rm(path.join(root, 'package.json'));
  await write('pubspec.yaml', 'name: app\ndependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.2.0\ndev_dependencies:\n  flutter_test:\n    sdk: flutter\n  lints: ^3.0.0 # note\n');
  const pub = await run('arbre-dependance', [{ inclureDev: 'oui' }]);
  assert.equal(pub.gestionnaire, 'pub');
  assert.deepEqual(pub.value.map((n) => [n.nom, n.plage, n.dev]), [['http', '^1.2.0', false], ['lints', '^3.0.0', true]]);
  await rm(path.join(root, 'pubspec.yaml'));
  await rejects(run('arbre-dependance'), 'manifest_not_found');
});

test('dependance-verifier : cohérence manifeste / verrou / node_modules', async () => {
  await write('package.json', pkgJson());
  await write('package-lock.json', lockFor());
  const good = await run('dependance-verifier');
  assert.equal(good.value, true); assert.equal(good.verifies, 3); assert.deepEqual(good.problemes, []);

  await write('package.json', pkgJson({ dependencies: { express: '^5.0.0', lodash: '~4.17.0', manquant: '^1.0.0' } }));
  const bad = await run('dependance-verifier');
  assert.equal(bad.value, false);
  const has = (nom, statut) => bad.problemes.some((p) => p.nom === nom && p.statut === statut);
  assert.ok(has('express', 'verrou-obsolete')); // le verrou déclare ^4.18.0
  assert.ok(has('manquant', 'absent-du-verrou'));
  assert.ok(bad.problemes.some((p) => p.nom === 'express' && p.statut === 'version-incompatible'));
  assert.equal((await run('dependance-verifier', ['lodash'])).value, true);
  await rejects(run('dependance-verifier', ['inconnu']), 'package_not_found');

  await write('package.json', pkgJson());
  await write('node_modules/lodash/package.json', JSON.stringify({ name: 'lodash', version: '4.16.0' }));
  const drift = await run('dependance-verifier', ['lodash']);
  assert.equal(drift.value, false);
  assert.ok(drift.problemes.some((p) => p.statut === 'node_modules-desynchronise'));
  assert.ok(drift.problemes.some((p) => p.statut === 'version-incompatible'));
});

test('satisfiesRange : sous-ensemble semver', () => {
  const cases = [
    ['1.2.3', '^1.0.0', true], ['2.0.0', '^1.0.0', false], ['0.2.5', '^0.2.1', true], ['0.3.0', '^0.2.1', false], ['0.0.3', '^0.0.3', true], ['0.0.4', '^0.0.3', false],
    ['1.2.9', '~1.2.3', true], ['1.3.0', '~1.2.3', false], ['1.2.3', '1.2.3', true], ['1.2.4', '1.2.3', false], ['1.4.0', '1.x', true], ['2.0.0', '1.x', false],
    ['1.2.3', '>=1.2.0', true], ['1.1.9', '>=1.2.0', false], ['1.2.3', '>1.2.3', false], ['1.2.4', '>1.2.3', true], ['1.2.3', '<1.2.4', true], ['1.2.3', '<=1.2.3', true],
    ['9.9.9', '*', true], ['9.9.9', 'latest', true], ['1.0.0', '>=1.0.0 <2.0.0', null], ['1.0.0', 'github:a/b', null], ['1.0.0', 'file:../x', null],
  ];
  for (const [version, range, expected] of cases) assert.equal(satisfiesRange(version, range), expected, `${version} ${range}`);
});

// ── Paquets ──
test('paquet-installer / mettre-a-jour : manifeste, adaptateur, restauration en cas d’échec', async () => {
  await write('package.json', `{\n    "name": "app",\n    "dependencies": { "zod": "^3.0.0" }\n}\n`);
  const sans = await run('paquet-installer', ['lodash', '^4.17.21']);
  assert.equal(sans.manifestMisAJour, true); assert.equal(sans.installation, 'non-executee');
  const data = JSON.parse(await read('package.json'));
  assert.deepEqual(Object.keys(data.dependencies), ['lodash', 'zod']); // tri alphabétique
  assert.match(await read('package.json'), /^\{\n {4}"name"/); // indentation conservée

  const calls = [];
  const packageManager = { resolveLatest: async (name) => (name === 'vitest' ? '2.1.0' : '1.0.0'), install: async (cwd, spec) => { calls.push(['install', cwd, spec]); return { ok: true }; }, update: async (cwd, spec) => { calls.push(['update', cwd, spec]); } };
  const dev = await run('paquet-installer', ['vitest', undefined, { dev: true }], { packageManager });
  assert.equal(dev.section, 'devDependencies'); assert.equal(dev.specification, '^2.1.0'); assert.equal(dev.installation, 'executee');
  assert.equal(calls[0][0], 'install'); assert.deepEqual(calls[0][2], { name: 'vitest', spec: '^2.1.0', dev: true });
  assert.equal((await run('paquet-installer', ['exact-pkg', '^1.2.3', '{"exact":true}'])).specification, '1.2.3');

  await rejects(run('paquet-installer', ['lodash', '^4.0.0']), 'package_exists');
  const up = await run('paquet-mettre-a-jour', ['lodash', '^5.0.0'], { packageManager });
  assert.equal(up.ancienne, '^4.17.21'); assert.equal(up.changementMajeur, true); assert.equal(calls.at(-1)[0], 'update');
  assert.equal((await run('paquet-mettre-a-jour', ['lodash', '^5.0.0'])).inchange, true);
  await rejects(run('paquet-mettre-a-jour', ['lodash', '^4.0.0']), 'downgrade_refused');
  assert.equal((await run('paquet-mettre-a-jour', ['lodash', '^4.0.0', { retrograder: true }])).value, true);
  await rejects(run('paquet-mettre-a-jour', ['absent', '^1.0.0']), 'package_not_found');

  const before = await read('package.json');
  const failing = { install: async () => { throw new Error('réseau coupé'); } };
  await rejects(run('paquet-installer', ['nouveau', '^1.0.0'], { packageManager: failing }), 'package_manager_failed');
  assert.equal(await read('package.json'), before);
});

test('paquet-* : refuse noms, versions et sources dangereux', async () => {
  await write('package.json', '{"name":"app"}');
  for (const bad of ['Pkg Majuscule', '../evil', 'a;rm -rf /', '', '@/x']) await assert.rejects(run('paquet-installer', [bad, '1.0.0']), (e) => ['invalid_package_name', 'invalid_argument'].includes(e.code), bad);
  for (const spec of ['latest-tag', 'git+https://github.com/a/b', 'file:../x', 'https://evil.cd/p.tgz', '1.0', '^1.0.0 || ^2.0.0']) await rejects(run('paquet-installer', ['ok-pkg', spec]), 'invalid_package_version');
  await rejects(run('paquet-installer', ['ok-pkg']), 'version_required');
  await rejects(run('paquet-installer', ['ok-pkg', 'latest']), 'version_required');
  assert.equal(JSON.parse(await read('package.json')).dependencies, undefined);
  await rm(path.join(root, 'package.json'));
  await rejects(run('paquet-installer', ['ok-pkg', '1.0.0']), 'manifest_not_found');
});

// ── Signature et publication ──
const keys = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });

test('signer-application : fichier, dossier, détection de modification, clés refusées', async () => {
  const { privateKey } = keys();
  await write('project.json', JSON.stringify({ appVersion: '1.4.0' }));
  await write('dist/app.aab', 'binaire-v1');
  const signed = await run('signer-application', ['dist/app.aab', privateKey]);
  assert.equal(signed.algorithme, 'ecdsa-p256'); assert.equal(signed.version, '1.4.0'); assert.equal(signed.signature, 'dist/app.aab.sig.json');
  assert.equal(JSON.stringify(signed).includes('PRIVATE KEY'), false);
  const record = JSON.parse(await read('dist/app.aab.sig.json'));
  assert.equal(record.format, 'berkios-app-signature/1'); assert.match(record.clePublique, /BEGIN PUBLIC KEY/); assert.equal(record.clePublique.includes('PRIVATE'), false);
  await rejects(run('signer-application', ['dist/app.aab', privateKey]), 'file_exists');
  assert.equal((await run('signer-application', ['dist/app.aab', privateKey, { replace: true }])).value, true);

  await write('web/index.html', '<p>a</p>'); await write('web/js/main.js', '1');
  assert.equal((await run('signer-application', ['web', privateKey])).value, true);

  await rejects(run('signer-application', ['dist/app.aab', 'pas une clé']), 'invalid_key');
  const rsaWeak = generateKeyPairSync('rsa', { modulusLength: 1024, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  await rejects(run('signer-application', ['dist/app.aab', rsaWeak.privateKey, { replace: true }]), 'invalid_key');
  await rejects(run('signer-application', ['../hors', privateKey]), 'path_outside_root');
  await assert.rejects(run('signer-application', ['absent.aab', privateKey]), (e) => e.code === 'ENOENT');
});

test('publier-application : simulation par défaut, contrôles, adaptateur et historique', async () => {
  const { privateKey } = keys();
  await write('project.json', JSON.stringify({ appVersion: '1.4.0' }));
  await write('dist/app.aab', 'binaire');
  await write('dist/app.ipa', 'ios');
  await rejects(run('publier-application', ['dist/app.aab', 'google-play']), 'signature_check_failed'); // non signé
  await run('signer-application', ['dist/app.aab', privateKey]);

  const dry = await run('publier-application', ['dist/app.aab', 'android']);
  assert.equal(dry.simulation, true); assert.equal(dry.plan.cible, 'google-play'); assert.equal(dry.plan.piste, 'internal'); assert.equal(dry.plan.version, '1.4.0');
  assert.equal(dry.plan.changelog, false); assert.ok(dry.plan.avertissements.length >= 2);
  await rejects(run('publier-application', ['dist/app.aab', 'app-store']), 'artifact_target_mismatch');
  await rejects(run('publier-application', ['dist/app.aab', 'amazon']), 'invalid_argument');
  await rejects(run('publier-application', ['dist/app.aab', 'google-play', { track: 'alpha' }]), 'invalid_argument');

  const published = [];
  const publisher = { publish: async (req) => { published.push(req); return { id: 'rel-42' }; } };
  await rejects(run('publier-application', ['dist/app.aab', 'google-play', { dryRun: false }], { publisher }), 'changelog_missing');
  await run('changelog-generer', ['1.4.0', ['feat: ajout des paiements', 'fix(ui): bouton cassé']]);
  await rejects(run('publier-application', ['dist/app.aab', 'google-play', { dryRun: false }]), 'publisher_unavailable');
  await rejects(run('publier-application', ['dist/app.aab', 'google-play', { dryRun: false, track: 'production' }], { publisher }), 'confirmation_required');

  const pinned = (await run('publier-application', ['dist/app.aab', 'google-play'])).plan.signature.empreinteCle;
  await rejects(run('publier-application', ['dist/app.aab', 'google-play', { empreinteCle: 'ab'.repeat(32) }]), 'signature_check_failed');
  const done = await run('publier-application', ['dist/app.aab', 'google-play', { dryRun: false, track: 'beta', empreinteCle: pinned }], { publisher });
  assert.equal(done.publie, true); assert.equal(done.resultat.id, 'rel-42');
  assert.equal(published[0].piste, 'beta'); assert.match(published[0].notes, /ajout des paiements/); assert.equal(path.basename(published[0].fichier), 'app.aab');
  assert.equal(JSON.stringify(published[0]).includes('PRIVATE'), false);
  const history = JSON.parse(await read('.berkios/publications.json')).publications;
  assert.equal(history[0].reference, 'rel-42'); assert.equal(history[0].version, '1.4.0');
  await run('publier-application', ['dist/app.aab', 'google-play', { dryRun: false, track: 'production', confirmerProduction: true }], { publisher });
  assert.equal(published.length, 2);

  await write('dist/app.aab', 'binaire-altere'); // modification après signature
  await rejects(run('publier-application', ['dist/app.aab', 'google-play']), 'signature_check_failed');
  await rejects(run('publier-application', ['dist/inconnu.aab', 'google-play']), 'artifact_not_found');
});

test('publier-application : un échec de l’adaptateur n’est pas journalisé', async () => {
  const { privateKey } = keys();
  await write('project.json', JSON.stringify({ appVersion: '2.0.0' }));
  await write('site/index.html', 'x');
  await run('signer-application', ['site', privateKey]);
  await run('changelog-generer', ['2.0.0', ['feat: site']]);
  const publisher = { publish: async () => { throw new Error('quota dépassé'); } };
  await rejects(run('publier-application', ['site', 'web', { dryRun: false }], { publisher }), 'publish_failed');
  await assert.rejects(read('.berkios/publications.json'));
});

// ── Changelog ──
test('changelog-generer : sections, doublons, insertion en tête, dry-run', async () => {
  await write('CHANGELOG.md', '## v1.0.0 — 2026-01-01\n\n### Ajouts\n- départ\n');
  await write('package.json', '{"version":"1.1.0"}');
  const result = await run('changelog-generer', [undefined, [
    'feat(api): ajouter les webhooks', 'fix: corriger le calcul de TVA', 'fix: corriger le calcul de TVA', 'feat!: nouvelle API', 'docs: guide',
    'security: durcir les cookies', 'chore: mise à jour des outils', 'message libre', { type: 'perf', message: 'index SQL', scope: 'db' },
  ], { date: '2026-10-31' }]);
  assert.equal(result.version, '1.1.0'); assert.equal(result.entrees, 8);
  const text = await read('CHANGELOG.md');
  assert.ok(text.startsWith('## v1.1.0 — 2026-10-31'));
  assert.ok(text.indexOf('## v1.1.0') < text.indexOf('## v1.0.0'));
  const order = ['Changements incompatibles', 'Sécurité', 'Ajouts', 'Corrections', 'Performances', 'Documentation', 'Maintenance', 'Autres'].map((s) => text.indexOf(`### ${s}`));
  assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), order.join(','));
  assert.match(text, /- \*\*api\*\* : ajouter les webhooks/);
  assert.equal((text.match(/corriger le calcul de TVA/g) ?? []).length, 1);
  await rejects(run('changelog-generer', ['1.1.0', ['fix: x']]), 'changelog_exists');
  const dry = await run('changelog-generer', ['v1.2.0', 'feat: a\nfix: b', { ecrire: false, date: '2026-11-01' }]);
  assert.equal(dry.ecrit, false); assert.match(dry.value, /^## v1\.2\.0 — 2026-11-01/); assert.equal(await read('CHANGELOG.md'), text);
  await rejects(run('changelog-generer', ['1.3.0']), 'entries_required');
  await rejects(run('changelog-generer', ['1.3.0', []]), 'invalid_argument');
  await rejects(run('changelog-generer', ['pas-une-version', ['fix: x']]), 'invalid_version');
  await rejects(run('changelog-generer', ['1.3.0', [42]]), 'invalid_argument');
  await rejects(run('changelog-generer', ['1.3.0', ['fix: x'], { date: 'demain' }]), 'invalid_argument');
});

test('changelog-generer : fichier absent, adaptateur git', async () => {
  const git = { log: async () => ['feat: depuis git', 'fix: aussi'] };
  const result = await run('changelog-generer', ['0.1.0', undefined, { date: '2026-10-31' }], { git });
  assert.equal(result.entrees, 2);
  const text = await read('CHANGELOG.md');
  assert.ok(text.startsWith('# Changelog\n\n## v0.1.0 — 2026-10-31'));
  assert.equal(await run('changelog-generer', ['0.2.0', ['fix: x'], { date: '2026-10-31' }]).then((r) => r.value.includes('v0.2.0')), true);
  assert.ok((await read('CHANGELOG.md')).startsWith('# Changelog\n\n## v0.2.0'));
});

// ── Migrations ──
test('migration-schema : créer, statut sans base, validations', async () => {
  const created = await run('migration-schema', ['creer', 'creer_clients', { timestamp: '20260101000000' }]);
  assert.equal(created.value, 'migrations/20260101000000_creer_clients.sql');
  assert.match(await read(created.value), /-- up[\s\S]*-- down/);
  await rejects(run('migration-schema', ['creer', 'creer_clients', { timestamp: '20260102000000' }]), 'migration_exists');
  await rejects(run('migration-schema', ['creer', 'ancienne', { timestamp: '20250101000000' }]), 'migration_order');
  await rejects(run('migration-schema', ['creer', 'Mauvais Nom']), 'invalid_argument');
  await rejects(run('migration-schema', ['creer', 'x', { timestamp: '2026' }]), 'invalid_argument');
  const status = await run('migration-schema', ['statut']);
  assert.equal(status.base, false); assert.equal(status.value[0].etat, 'inconnu');
  await rejects(run('migration-schema', ['appliquer']), 'db_unavailable');
  await rejects(run('migration-schema', ['detruire']), 'invalid_argument');
});

test('migration-schema : appliquer, statut, dérive, annuler sur une vraie base SQLite', async () => {
  const db = new DatabaseSync(':memory:');
  await write('migrations/20260101000000_clients.sql', '-- up\nCREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT);\nINSERT INTO clients (nom) VALUES (\'Amina\');\n-- down\nDROP TABLE clients;\n');
  await write('migrations/20260102000000_email.sql', '-- up\nALTER TABLE clients ADD COLUMN email TEXT;\n-- down\nALTER TABLE clients DROP COLUMN email;\n');
  await write('migrations/20260103000000_sans_retour.sql', '-- up\nCREATE TABLE notes (id INTEGER);\n');

  let status = await run('migration-schema', ['statut'], { db });
  assert.deepEqual(status.resume, { total: 3, appliquees: 0, enAttente: 3, modifiees: 0, orphelines: 0 });
  const first = await run('migration-schema', ['appliquer', '20260102000000'], { db });
  assert.deepEqual(first.appliquees, ['20260101000000', '20260102000000']); assert.equal(first.enAttente, 0);
  assert.equal(db.prepare('SELECT nom FROM clients').get().nom, 'Amina');
  assert.equal((await run('migration-schema', ['appliquer', '20260102000000'], { db })).value, 0); // idempotent
  assert.equal((await run('migration-schema', ['appliquer'], { db })).value, 1);
  status = await run('migration-schema', ['statut'], { db });
  assert.equal(status.resume.appliquees, 3);

  await rejects(run('migration-schema', ['annuler', 1], { db }), 'confirmation_required');
  await rejects(run('migration-schema', ['annuler', 1, { confirmer: true }], { db }), 'migration_no_down');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sqlite_master WHERE name = ?').get('notes').n, 1);
  await run('migration-schema', ['appliquer'], { db }).catch(() => {});
  db.exec('DROP TABLE notes; DELETE FROM _berkios_migrations WHERE id = \'20260103000000\'');
  await rm(path.join(root, 'migrations/20260103000000_sans_retour.sql'));
  const undone = await run('migration-schema', ['annuler', 2, { confirmer: true }], { db });
  assert.deepEqual(undone.annulees, ['20260102000000', '20260101000000']);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sqlite_master WHERE name = ?').get('clients').n, 0);

  await write('migrations/20260101000000_clients.sql', '-- up\nCREATE TABLE clients (id INTEGER PRIMARY KEY);\n-- down\nDROP TABLE clients;\n');
  await run('migration-schema', ['appliquer', '20260101000000'], { db });
  await write('migrations/20260101000000_clients.sql', '-- up\nCREATE TABLE clients (id INTEGER PRIMARY KEY, extra TEXT);\n-- down\nDROP TABLE clients;\n');
  assert.equal((await run('migration-schema', ['statut'], { db })).value[0].etat, 'modifiee');
  await rejects(run('migration-schema', ['appliquer'], { db }), 'migration_drift');
  db.close();
});

test('migration-schema : échec SQL = transaction annulée, les suivantes ne sont pas jouées', async () => {
  const db = new DatabaseSync(':memory:');
  await write('migrations/20260101000000_ok.sql', '-- up\nCREATE TABLE a (id INTEGER);\n-- down\nDROP TABLE a;\n');
  await write('migrations/20260102000000_ko.sql', '-- up\nCREATE TABLE b (id INTEGER);\nINSERT INTO table_inexistante VALUES (1);\n-- down\nDROP TABLE b;\n');
  await write('migrations/20260103000000_apres.sql', '-- up\nCREATE TABLE c (id INTEGER);\n-- down\nDROP TABLE c;\n');
  await assert.rejects(run('migration-schema', ['appliquer'], { db }), (e) => { assert.equal(e.code, 'migration_failed'); assert.deepEqual(e.appliquees, ['20260101000000']); return true; });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\'").all().map((r) => r.name);
  assert.deepEqual(tables, ['a']); // b annulée (transaction), c jamais exécutée
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _berkios_migrations').get().n, 1);
  await write('migrations/20260102000000_ko.sql', '-- up\n-- vide\n-- down\n');
  await rejects(run('migration-schema', ['appliquer'], { db }), 'migration_empty');
  db.close();
});

test('exécution refusée hors liste et hors workspace', async () => {
  await rejects(run('version-inconnue'), 'command_unavailable');
  await rejects(run('feature-flag-verifier', Array(9).fill('x')), 'invalid_arguments');
  await mkdir(path.join(root, 'ext'));
  await write('ext/x.json', '{}');
  await rejects(run('asset-charger', ['../../etc/passwd.png']), 'path_outside_root');
});
