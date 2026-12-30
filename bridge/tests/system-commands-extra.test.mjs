import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { executeSystemCommand, SYSTEM_COMMANDS } from '../system-commands.mjs';
import { EXTRA_SYSTEM_COMMANDS, SESSION_ID } from '../system-commands-extra.mjs';
import { SYSTEM_COMMAND_REGISTRY } from '../system-command-registry.mjs';
import { authorizeSystemCommand } from '../system-command-policy.mjs';
import { isPrivateAddress } from '../system-network.mjs';

let root;
test.beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'berkios-extra-')); });
test.afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const run = (command, args = [], options = {}) => executeSystemCommand(command, args, { root, ...options });
const lan = { allowPrivateNetwork: true };

// ── serveur HTTP local de test ──
async function withServer(fn) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/ok') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'x-test': '1', 'set-cookie': 'sid=secret' }); return res.end(req.method === 'HEAD' ? undefined : 'hello'); }
    if (url.pathname === '/redirect') { res.writeHead(302, { location: '/ok' }); return res.end(); }
    if (url.pathname === '/big') { res.writeHead(200); return res.end(Buffer.alloc(2 * 1024 * 1024, 97)); }
    if (url.pathname === '/nohead') { if (req.method === 'HEAD') { res.writeHead(405); return res.end(); } res.writeHead(200); return res.end('x'); }
    if (url.pathname === '/echo') { const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ method: req.method, type: req.headers['content-type'], body: Buffer.concat(chunks).toString() })); }); return; }
    res.writeHead(404); res.end('no');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await fn(`http://127.0.0.1:${server.address().port}`, server.address().port); } finally { await new Promise(resolve => server.close(resolve)); }
}
const closedPort = () => new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });


test('Passo : hachage salé, vérification et commandes natives exposées', async () => {
  const hash = (await run('mot-de-passe-hacher-pbkdf2', ['mot-de-passe-test'])).value;
  assert.match(hash, /^\$passo\$pbkdf2-sha256\$/);
  assert.equal((await run('mot-de-passe-verifier', ['mot-de-passe-test', hash])).value, true);
  assert.equal((await run('mot-de-passe-verifier', ['mauvais', hash])).value, false);
  assert.equal((await run('empreinte-mot-de-passe-valider', [hash])).value, true);
  assert.equal((await run('mot-de-passe-verifier-sans-erreur', ['x', 'pas-une-empreinte'])).value, false);
  assert.deepEqual((await run('passo-algorithmes')).value, ['pbkdf2-hmac-sha256']);
});

test('commandes supplémentaires : identifiants uniques, actifs et décrits par le registre', () => {
  assert.equal(EXTRA_SYSTEM_COMMANDS.length, 254);
  assert.equal(new Set(EXTRA_SYSTEM_COMMANDS).size, 254);
  for (const id of EXTRA_SYSTEM_COMMANDS) assert.ok(SYSTEM_COMMANDS.includes(id), id);
  assert.equal(SYSTEM_COMMANDS.length, 313);
  const registry = new Map(SYSTEM_COMMAND_REGISTRY.map(c => [c.id, c]));
  for (const id of EXTRA_SYSTEM_COMMANDS) {
    const c = registry.get(id); assert.ok(c, `registre : ${id}`);
    for (const lang of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[lang] && c.labels[lang].length > 8, `${id} ${lang}`);
    assert.match(c.permission, /^[a-z]+\.[a-z.]+$/);
  }
});
test('le catalogue du compilateur est identique au registre du Bridge', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../compiler/src/system-command-registry.json', import.meta.url), 'utf8'));
  assert.deepEqual(catalog.commands, JSON.parse(JSON.stringify(SYSTEM_COMMAND_REGISTRY)));
});
test('les nouvelles permissions sont exigées par la politique', () => {
  assert.equal(authorizeSystemCommand('reseau-http-get', ['workspace.read']).status, 403);
  assert.equal(authorizeSystemCommand('reseau-http-get', ['workspace.read']).requiredPermission, 'network.read');
  assert.equal(authorizeSystemCommand('reseau-http-get', ['network.read']).ok, true);
  assert.equal(authorizeSystemCommand('reseau-http-post', ['network.read']).requiredPermission, 'network.write');
  assert.equal(authorizeSystemCommand('reseau-telecharger', ['network.read', 'workspace.write']).requiredPermission, 'network.download');
  assert.equal(authorizeSystemCommand('disque-supprimer-dossier', ['workspace.write']).requiredPermission, 'workspace.delete');
});

// ── Réseau ──
test('adresses privées : détection IPv4 et IPv6', () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.16.0.1', '172.31.255.1', '169.254.1.1', '0.0.0.0', '100.64.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '224.0.0.1']) assert.equal(isPrivateAddress(a), true, a);
  for (const a of ['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111']) assert.equal(isPrivateAddress(a), false, a);
});
test('refuse par défaut les adresses locales et les schémas non http', async () => {
  await withServer(async (base, port) => {
    await assert.rejects(run('reseau-http-get', [`${base}/ok`]), { code: 'private_address_blocked' });
    await assert.rejects(run('reseau-url-accessible', [`${base}/ok`]), { code: 'private_address_blocked' });
    await assert.rejects(run('reseau-port-verifier', ['127.0.0.1', port]), { code: 'private_address_blocked' });
    await assert.rejects(run('reseau-http-get', [`http://localhost:${port}/ok`]), { code: 'private_address_blocked' });
  });
  await assert.rejects(run('reseau-http-get', ['file:///etc/passwd']), { code: 'invalid_url' });
  await assert.rejects(run('reseau-http-get', ['http://user:pw@example.org/']), { code: 'invalid_url' });
  await assert.rejects(run('reseau-http-get', ['http://[::1]:80/']), { code: 'private_address_blocked' });
});
test('reseau-url-accessible, reseau-latence et reseau-entetes', async () => {
  await withServer(async (base, port) => {
    assert.equal((await run('reseau-url-accessible', [`${base}/ok`], lan)).value, true);
    assert.equal((await run('reseau-url-accessible', [`${base}/absent`], lan)).value, false);
    assert.equal((await run('reseau-url-accessible', [`${base}/nohead`], lan)).value, true);
    assert.equal((await run('reseau-url-accessible', [`http://127.0.0.1:${await closedPort()}/`], lan)).value, false);
    const latency = await run('reseau-latence', [`${base}/ok`], lan); assert.ok(Number.isInteger(latency.value) && latency.value >= 0 && latency.value < 5000);
    const headers = await run('reseau-entetes', [`${base}/ok`], lan);
    assert.equal(headers.value['x-test'], '1'); assert.equal(headers.status, 200); assert.equal('set-cookie' in headers.value, false);
  });
});
test('reseau-http-get : corps, statut, redirections non suivies, taille bornée', async () => {
  await withServer(async (base) => {
    const ok = await run('reseau-http-get', [`${base}/ok`], lan); assert.deepEqual([ok.status, ok.body, ok.contentType], [200, 'hello', 'text/plain; charset=utf-8']);
    assert.equal((await run('reseau-http-get', [`${base}/redirect`], lan)).status, 302);
    assert.equal((await run('reseau-http-get', [`${base}/absent`], lan)).status, 404);
    await assert.rejects(run('reseau-http-get', [`${base}/big`], lan), { code: 'response_too_large' });
  });
});
test('reseau-http-post : envoi, type de contenu, limites', async () => {
  await withServer(async (base) => {
    const r = await run('reseau-http-post', [`${base}/echo`, 'Bonjour é', 'text/plain; charset=utf-8'], lan);
    assert.deepEqual(JSON.parse(r.body), { method: 'POST', type: 'text/plain; charset=utf-8', body: 'Bonjour é' });
    assert.equal(JSON.parse((await run('reseau-http-post', [`${base}/echo`, '{"a":1}', 'application/json'], lan)).body).type, 'application/json');
    await assert.rejects(run('reseau-http-post', [`${base}/echo`, 'x', 'pas un type'], lan), { code: 'invalid_argument' });
    await assert.rejects(run('reseau-http-post', [`${base}/echo`, 'x'.repeat(257 * 1024)], lan), { code: 'file_too_large' });
    const big = await run('reseau-http-post', [`${base}/echo`, 'y'.repeat(100 * 1024)], lan); assert.equal(JSON.parse(big.body).body.length, 100 * 1024);
  });
});
test('reseau-telecharger : écrit dans le workspace, sans écraser, statut vérifié', async () => {
  await withServer(async (base) => {
    const r = await run('reseau-telecharger', [`${base}/ok`, 'dl/page.txt'], lan);
    assert.deepEqual([r.downloaded, r.bytes, r.path], [true, 5, 'dl/page.txt']);
    assert.equal(await readFile(path.join(root, 'dl/page.txt'), 'utf8'), 'hello');
    await assert.rejects(run('reseau-telecharger', [`${base}/ok`, 'dl/page.txt'], lan), { code: 'file_exists' });
    await assert.rejects(run('reseau-telecharger', [`${base}/absent`, 'dl/x.txt'], lan), { code: 'http_status' });
    await assert.rejects(run('reseau-telecharger', [`${base}/ok`, '../dehors.txt'], lan), { code: 'path_outside_root' });
  });
});
test('reseau-port-verifier et reseau-dns-resoudre', async () => {
  await withServer(async (base, port) => {
    assert.equal((await run('reseau-port-verifier', ['127.0.0.1', port], lan)).value, true);
    assert.equal((await run('reseau-port-verifier', ['127.0.0.1', String(await closedPort())], lan)).value, false);
  });
  await assert.rejects(run('reseau-port-verifier', ['127.0.0.1', 70000], lan), { code: 'invalid_argument' });
  await assert.rejects(run('reseau-port-verifier', ['mauvais hote', 80], lan), { code: 'invalid_host' });
  const resolved = (await run('reseau-dns-resoudre', ['localhost'])).value; assert.ok(Array.isArray(resolved) && resolved.length > 0 && resolved.every(x => net.isIP(x)));
  await assert.rejects(run('reseau-dns-resoudre', ['mauvais hote']), { code: 'invalid_host' });
});
test('informations réseau locales : connecte, ip, nom d’hôte, interfaces, proxy, statut', async () => {
  assert.equal(typeof (await run('reseau-connecte')).value, 'boolean');
  const ip = (await run('reseau-ip-locale')).value; assert.ok(ip === '' || net.isIPv4(ip));
  assert.equal((await run('reseau-nom-hote')).value, os.hostname());
  const list = (await run('reseau-interface-lister')).value; assert.ok(Array.isArray(list));
  for (const item of list) { assert.deepEqual(Object.keys(item).sort(), ['adresse', 'famille', 'interne', 'nom']); }
  const status = await run('reseau-statut'); assert.deepEqual(Object.keys(status).sort(), ['connected', 'hostname', 'interfaces', 'ipv4']);
  const saved = { a: process.env.HTTP_PROXY, b: process.env.HTTPS_PROXY };
  process.env.HTTP_PROXY = 'http://utilisateur:motdepasse@proxy.local:3128'; process.env.HTTPS_PROXY = 'pas une url';
  try {
    const proxy = (await run('reseau-proxy-lire')).value;
    assert.equal(proxy.http, 'http://proxy.local:3128/'); assert.equal(proxy.https, '[valeur invalide]');
    assert.doesNotMatch(JSON.stringify(proxy), /utilisateur|motdepasse/);
  } finally { if (saved.a === undefined) delete process.env.HTTP_PROXY; else process.env.HTTP_PROXY = saved.a; if (saved.b === undefined) delete process.env.HTTPS_PROXY; else process.env.HTTPS_PROXY = saved.b; }
});

// ── Système ──
test('commandes système en lecture seule', async () => {
  const boot = new Date((await run('systeme-demarrage')).value); assert.ok(boot.getTime() < Date.now() && Date.now() - boot.getTime() >= os.uptime() * 1000 - 5000);
  assert.equal((await run('systeme-plateforme')).value, process.platform);
  assert.equal(typeof (await run('systeme-modele-processeur')).value, 'string');
  const load = (await run('systeme-charge')).value; for (const k of ['m1', 'm5', 'm15']) assert.ok(Number.isFinite(load[k]) && load[k] >= 0);
  const used = (await run('systeme-memoire-utilisee')).value; assert.ok(used >= 0 && used <= 100);
  assert.equal((await run('systeme-pid')).value, process.pid);
  assert.equal((await run('systeme-version-runtime')).value, process.version);
  assert.equal((await run('systeme-separateur-chemin')).value, path.sep);
});

// ── Sécurité, session, génération ──
test('permission-verifier reflète uniquement les permissions accordées à l’appel', async () => {
  assert.equal((await run('permission-verifier', ['workspace.read'], { grantedPermissions: ['workspace.read', 'security.check'] })).value, true);
  assert.equal((await run('permission-verifier', ['workspace.delete'], { grantedPermissions: ['workspace.read'] })).value, false);
  assert.equal((await run('permission-verifier', ['workspace.read'])).value, false);
  await assert.rejects(run('permission-verifier', ['Pas Valide!']), { code: 'invalid_argument' });
});
test('secret-masquer ne révèle jamais plus de la moitié d’un secret', async () => {
  assert.equal((await run('secret-masquer', ['abcdefghij'])).value, '******ghij');
  assert.equal((await run('secret-masquer', ['abcd'])).value, '****');
  assert.equal((await run('secret-masquer', ['abcdefgh'])).value, '********');
  assert.equal((await run('secret-masquer', ['abcdef', 2])).value, '****ef');
  assert.equal((await run('secret-masquer', ['abcdef', '0'])).value, '******');
  assert.equal((await run('secret-masquer', ['éèàùçôêî', 3])).value, '*****ôêî');
  await assert.rejects(run('secret-masquer', ['abc', 9]), { code: 'invalid_argument' });
});
test('chaine-hachage et chaine-hmac : vecteurs de référence', async () => {
  assert.equal((await run('chaine-hachage', ['abc'])).value, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.match((await run('chaine-hachage', ['abc', 'SHA512'])).value, /^ddaf35a193617aba/);
  assert.equal((await run('chaine-hachage', ['abc', 'sha384'])).algorithm, 'sha384');
  await assert.rejects(run('chaine-hachage', ['abc', 'md5']), { code: 'invalid_algorithm' });
  assert.equal((await run('chaine-hmac', ['The quick brown fox jumps over the lazy dog', 'key'])).value, 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  await assert.rejects(run('chaine-hmac', ['x', '']), { code: 'invalid_argument' });
  await assert.rejects(run('chaine-hmac', ['x', 'k', 'sha1']), { code: 'invalid_algorithm' });
});
test('uuid, identifiant de session et entier aléatoire sûr', async () => {
  const u1 = (await run('uuid-generer')).value, u2 = (await run('uuid-generer')).value;
  assert.match(u1, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); assert.notEqual(u1, u2);
  assert.equal((await run('session-id')).value, SESSION_ID); assert.equal((await run('session-id')).value, SESSION_ID);
  const seen = new Set(); for (let i = 0; i < 200; i++) { const n = (await run('nombre-aleatoire-securise', ['3', 5])).value; assert.ok(n >= 3 && n <= 5); seen.add(n); }
  assert.deepEqual([...seen].sort(), [3, 4, 5]);
  assert.equal((await run('nombre-aleatoire-securise', [7, 8])).value >= 7, true);
  await assert.rejects(run('nombre-aleatoire-securise', [5, 5]), { code: 'invalid_range' });
  await assert.rejects(run('nombre-aleatoire-securise', ['a', 5]), { code: 'invalid_argument' });
});

// ── Données ──
test('encodages hexadécimal et adresse web', async () => {
  assert.equal((await run('chaine-encoder-hex', ['é'])).value, 'c3a9');
  assert.equal((await run('chaine-decoder-hex', ['c3a9'])).value, 'é');
  await assert.rejects(run('chaine-decoder-hex', ['c3a']), { code: 'invalid_hex' });
  await assert.rejects(run('chaine-decoder-hex', ['ff']), { code: 'invalid_utf8' });
  assert.equal((await run('chaine-encoder-url', ['a b&c=é'])).value, 'a%20b%26c%3D%C3%A9');
  assert.equal((await run('chaine-decoder-url', ['a%20b%26c%3D%C3%A9'])).value, 'a b&c=é');
  await assert.rejects(run('chaine-decoder-url', ['%E0%A4%A']), { code: 'invalid_url_encoding' });
});
test('terminal-valider-commande valide la syntaxe sans rien exécuter', async () => {
  const ok = await run('terminal-valider-commande', ['git status --short']);
  assert.deepEqual([ok.value, ok.valid, ok.allowed, ok.program, ok.args], [true, true, true, 'git', ['status', '--short']]);
  assert.deepEqual((await run('terminal-valider-commande', ['node "mon script.js" \'a b\''])).args, ['mon script.js', 'a b']);
  assert.equal((await run('terminal-valider-commande', ['Node.EXE --version'])).allowed, true);
  const notAllowed = await run('terminal-valider-commande', ['rm -rf dossier']); assert.deepEqual([notAllowed.value, notAllowed.valid, notAllowed.reason], [false, true, 'program_not_allowed']);
  assert.equal((await run('terminal-valider-commande', ['/usr/bin/git status'])).allowed, false);
  for (const bad of ['git status; rm -rf /', 'git status && ls', 'ls | grep a', 'echo `whoami`', 'echo $(id)', 'cat < /etc/passwd', 'git log > out.txt', 'dir C:\\Users', 'echo $HOME']) {
    const r = await run('terminal-valider-commande', [bad]); assert.deepEqual([r.value, r.reason], [false, 'forbidden_character'], bad);
  }
  assert.equal((await run('terminal-valider-commande', ['git "abc'])).reason, 'unterminated_quote');
  assert.equal((await run('terminal-valider-commande', ['   '])).reason, 'empty_command');
  assert.equal((await run('terminal-valider-commande', ['git status\nrm -rf /'])).reason, 'control_character');
});

// ── Fichiers ──
test('écriture, lecture, listage, création et suppression de dossiers', async () => {
  assert.deepEqual(await run('disque-ecrire-texte', ['notes/a.txt', 'Bonjour é\nligne 2\n']), { written: true, bytes: 19 });
  assert.equal((await run('disque-lire-texte', ['notes/a.txt'])).value, 'Bonjour é\nligne 2\n');
  const large = 'ligne de texte\n'.repeat(20000); await run('disque-ecrire-texte', ['grand.txt', large]); assert.equal((await run('disque-lire-texte', ['grand.txt'])).value, large);
  await assert.rejects(run('disque-ecrire-texte', ['trop.txt', 'x'.repeat(1024 * 1024 + 1)]), { code: 'file_too_large' });
  await run('disque-ecrire-texte', ['notes/a.txt', 'remplacé']); assert.equal((await run('disque-lire-texte', ['notes/a.txt'])).value, 'remplacé');
  await run('disque-creer-dossier', ['notes/sous/profond']); await run('disque-ecrire-texte', ['b.txt', 'b']);
  assert.deepEqual((await run('disque-lister', [])).value, ['b.txt', 'grand.txt', 'notes/']);
  assert.deepEqual((await run('disque-lister', ['notes'])).value, ['a.txt', 'sous/']);
  await assert.rejects(run('disque-supprimer-dossier', ['notes']), { code: 'directory_not_empty' });
  assert.deepEqual(await run('disque-supprimer-dossier', ['notes/sous/profond']), { deleted: true });
  await assert.rejects(run('disque-supprimer-dossier', ['.']), { code: 'root_protected' });
  await assert.rejects(run('disque-supprimer-dossier', ['b.txt']), { code: 'not_a_directory' });
  await assert.rejects(run('disque-lire-texte', ['../x']), { code: 'path_outside_root' });
});
test('compter-lignes, premières/dernières lignes, est-vide, modifie-le', async () => {
  await run('disque-ecrire-texte', ['l.txt', 'a\nb\nc\n']); await run('disque-ecrire-texte', ['m.txt', 'a\r\nb']); await run('disque-ecrire-texte', ['v.txt', '']);
  assert.equal((await run('disque-compter-lignes', ['l.txt'])).value, 3); assert.equal((await run('disque-compter-lignes', ['m.txt'])).value, 2); assert.equal((await run('disque-compter-lignes', ['v.txt'])).value, 0);
  assert.deepEqual((await run('disque-premieres-lignes', ['l.txt', 2])).value, ['a', 'b']);
  assert.deepEqual((await run('disque-dernieres-lignes', ['l.txt', '2'])).value, ['b', 'c']);
  assert.deepEqual((await run('disque-dernieres-lignes', ['l.txt', 99])).value, ['a', 'b', 'c']);
  await assert.rejects(run('disque-premieres-lignes', ['l.txt', 0]), { code: 'invalid_argument' });
  await mkdir(path.join(root, 'vide')); await mkdir(path.join(root, 'plein')); await writeFile(path.join(root, 'plein', 'x'), 'x');
  assert.deepEqual([(await run('disque-est-vide', ['v.txt'])).value, (await run('disque-est-vide', ['l.txt'])).value, (await run('disque-est-vide', ['vide'])).value, (await run('disque-est-vide', ['plein'])).value], [true, false, true, false]);
  await utimes(path.join(root, 'l.txt'), new Date('2024-03-05T10:20:30Z'), new Date('2024-03-05T10:20:30Z'));
  assert.equal((await run('disque-modifie-le', ['l.txt'])).value, '2024-03-05T10:20:30.000Z');
});
test('JSON : écriture indentée, lecture, fichier invalide', async () => {
  const data = { nom: 'Équipe', liste: [1, 2, { x: true }], vide: null };
  await run('disque-ecrire-json', ['data/projet.json', data]);
  assert.equal(await readFile(path.join(root, 'data/projet.json'), 'utf8'), `${JSON.stringify(data, null, 2)}\n`);
  assert.deepEqual((await run('disque-lire-json', ['data/projet.json'])).value, data);
  await run('disque-ecrire-json', ['t.json', 'texte']); assert.equal((await run('disque-lire-json', ['t.json'])).value, 'texte');
  await run('disque-ecrire-texte', ['casse.json', '{ pas du json']);
  await assert.rejects(run('disque-lire-json', ['casse.json']), { code: 'invalid_json' });
  await assert.rejects(run('disque-ecrire-json', ['u.json']), { code: 'invalid_argument' });
});
test('remplacer-texte, taille-dossier, lister-recursif, fichier-comparer', async () => {
  await run('disque-ecrire-texte', ['r.txt', 'un chat, un chien, un chat']);
  assert.deepEqual(await run('disque-remplacer-texte', ['r.txt', 'chat', 'lion']), { replaced: 2 });
  assert.equal((await run('disque-lire-texte', ['r.txt'])).value, 'un lion, un chien, un lion');
  assert.deepEqual(await run('disque-remplacer-texte', ['r.txt', 'zèbre', 'x']), { replaced: 0 });
  await assert.rejects(run('disque-remplacer-texte', ['r.txt', '', 'x']), { code: 'invalid_argument' });
  await run('disque-ecrire-texte', ['d/a.txt', '12345']); await run('disque-ecrire-texte', ['d/e/b.txt', '123']); await run('disque-ecrire-texte', ['d/c.md', 'x']);
  assert.equal((await run('disque-taille-dossier', ['d'])).value, 9);
  assert.deepEqual((await run('disque-lister-recursif', ['d'])).value, ['a.txt', 'c.md', 'e/b.txt']);
  assert.deepEqual((await run('disque-lister-recursif', [])).value.filter(x => x.startsWith('d/')), ['d/a.txt', 'd/c.md', 'd/e/b.txt']);
  await run('disque-ecrire-texte', ['d/copie.txt', '12345']);
  assert.equal((await run('fichier-comparer', ['d/a.txt', 'd/copie.txt'])).value, true);
  assert.equal((await run('fichier-comparer', ['d/a.txt', 'd/c.md'])).value, false);
});

// ── Sécurité des chemins : liens symboliques ──
test('un lien symbolique ne permet pas de sortir du workspace (anciennes et nouvelles commandes)', async () => {
  const outside = await mkdtemp(path.join(os.tmpdir(), 'berkios-dehors-'));
  try {
    await writeFile(path.join(outside, 'secret.txt'), 'confidentiel');
    await symlink(outside, path.join(root, 'lien'), 'dir');
    await symlink(path.join(outside, 'secret.txt'), path.join(root, 'fichier-lien.txt'));
    for (const [command, args] of [['disque-lire-texte', ['lien/secret.txt']], ['disque-lire-texte', ['fichier-lien.txt']], ['disque-lire-lignes', ['lien/secret.txt']], ['disque-ecrire-texte', ['lien/nouveau.txt', 'x']],
      ['disque-lister', ['lien']], ['disque-creer-dossier', ['lien/sous']], ['disque-existe', ['lien/secret.txt']], ['fichier-hachage', ['fichier-lien.txt']]]) {
      await assert.rejects(run(command, args), { code: 'path_outside_root' }, `${command} ${args[0]}`);
    }
    assert.equal(await readFile(path.join(outside, 'secret.txt'), 'utf8'), 'confidentiel');
    await assert.rejects(stat(path.join(outside, 'nouveau.txt')), { code: 'ENOENT' });
    await mkdir(path.join(root, 'reel')); await symlink(path.join(root, 'reel'), path.join(root, 'alias'), 'dir'); // lien interne : autorisé
    await run('disque-ecrire-texte', ['alias/ok.txt', 'ok']); assert.equal((await run('disque-lire-texte', ['reel/ok.txt'])).value, 'ok');
    await run('disque-ecrire-texte', ['plein/x.txt', 'x']);
    assert.ok(!(await run('disque-lister-recursif', [])).value.some(x => x.startsWith('lien/')), 'les liens ne sont pas parcourus');
  } finally { await rm(outside, { recursive: true, force: true }); }
});
test('les commandes non activées restent refusées', async () => {
  await assert.rejects(run('application-ouvrir', ['notepad']), { code: 'command_unavailable' });
  await assert.rejects(run('reseau-certificat', ['example.org']), { code: 'command_unavailable' });
});


test('commandes appareil : adaptateur natif requis et résultats délégués', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-device-'));
  try {
    await assert.rejects(
      executeSystemCommand('gps-position', [], { root }),
      (error) => error?.code === 'device_adapter_unavailable' || error?.status === 501
    );
    const result = await executeSystemCommand('gps-position', [], {
      root,
      deviceAdapter: async (command, args) => ({ command, args, latitude: 1.23 }),
    });
    assert.equal(result.command, 'gps-position');
    assert.equal(result.latitude, 1.23);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test('gestion d’état : observer, notifier, store, undo et redo', async () => {
  const key = `test-${randomUUID()}`;
  const set = await run('etat-notifier', [key, 4]);
  assert.equal(set.value, 4);
  assert.equal((await run('etat-observer', [key])).value, 4);
  await run('undo');
  assert.equal((await run('etat-observer', [key])).exists, false);
  await run('redo');
  assert.equal((await run('etat-observer', [key])).value, 4);
  const store = `store-${randomUUID()}`;
  await run('store-creer', [store, { count: 0 }]);
  await run('store-dispatch', [store, { type: 'increment', key: 'count', amount: 2 }]);
  assert.equal((await run('store-dispatch', [store, { type: 'increment', key: 'count', amount: 2 }])).state.count, 4);
});

test('helpers HTTP : backoff et limite de fréquence', async () => {
  assert.equal((await run('http-backoff', [3, 100, 1000])).value, 800);
  const key = `limit-${randomUUID()}`;
  assert.equal((await run('rate-limit-respecter', [key, 1, 60000])).allowed, true);
  assert.equal((await run('rate-limit-respecter', [key, 1, 60000])).allowed, false);
});


test('concurrence : tâches, promesses, worker thread et exécution parallèle', async () => {
  const task = await run('async-executer', ['somme', [[2, 3, 4]]]);
  assert.equal((await run('await-resultat', [task.taskId])).value, 9);
  const promise = await run('promesse-creer', ['concatener', [['ber', 'kios']]]);
  assert.equal((await run('promesse-attendre', [promise.taskId])).value, 'berkios');
  const worker = await run('tache-lancer', ['somme', [[10, 20]]]);
  assert.equal((await run('await-resultat', [worker.taskId])).value, 30);
  const parallel = await run('parallele-executer', [[{ operation: 'somme', args: [[1, 2]] }, { operation: 'hachage-sha256', args: ['x'] }]]);
  assert.deepEqual(parallel.results.map(x => x.status), ['fulfilled', 'fulfilled']);
  const denied = await run('async-executer', ['shell', []]);
  await assert.rejects(run('await-resultat', [denied.taskId]), { code: 'operation_not_allowed' });
  const cancellable = await run('async-executer', ['attendre', [10000, 'too late']]);
  assert.equal((await run('tache-annuler', [cancellable.taskId])).cancelled, true);
  await assert.rejects(run('await-resultat', [cancellable.taskId]), { code: 'task_cancelled' });
});

test('concurrence : mutex, sémaphore et compteur atomique', async () => {
  const key = `mutex-${randomUUID()}`;
  const lock = await run('verrou-acquerir', [key]);
  assert.equal(lock.acquired, true);
  await assert.rejects(run('verrou-liberer', [key, 'wrong-token']), { code: 'invalid_lock_token' });
  assert.equal((await run('verrou-liberer', [key, lock.token])).released, true);
  const sem = `sem-${randomUUID()}`;
  assert.equal((await run('semaphore', [sem, 'acquerir', 2])).active, 1);
  assert.equal((await run('semaphore', [sem, 'liberer', 2])).available, 2);
  const counter = `counter-${randomUUID()}`;
  assert.equal((await run('atomique-incrementer', [counter, 3])).value, 3);
  assert.equal((await run('atomique-incrementer', [counter])).value, 4);
});

test('concurrence : files, bus d’événements, debounce et throttle', async () => {
  const q = `queue-${randomUUID()}`;
  await run('file-attente-creer', [q, [1]]); await run('file-attente-ajouter', [q, 2]);
  assert.equal((await run('file-attente-traiter', [q])).value, 1);
  assert.equal((await run('file-attente-traiter', [q])).value, 2);
  const event = `event-${randomUUID()}`;
  await run('evenement-emettre', [event, { ok: true }]);
  assert.deepEqual((await run('evenement-ecouter', [event])).value, { ok: true });
  const debounced = await run('debounce', [`debounce-${randomUUID()}`, 1, 'done']);
  assert.equal(debounced.executed, true);
  const throttle = `throttle-${randomUUID()}`;
  assert.equal((await run('throttle', [throttle, 1000, 'first'])).executed, true);
  assert.equal((await run('throttle', [throttle, 1000, 'second'])).executed, false);
});
