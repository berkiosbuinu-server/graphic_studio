import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, readdir, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FtpLab, FtpClient, COMMANDS, COMMAND_IDS, executeFtpLabCommand, buildManifest, parseListing, parsePasv, parseEpsv, parsePath, ReplyParser, checkLine, checkHost, isPrivateAddress } from '../src/index.mjs';
import { startMockFtp } from './helpers/mock-ftp-server.mjs';

// ── Certificat auto-signé pour les tests FTPS (openssl requis, sinon ces tests sont ignorés) ──────────
let creds = null;
try {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ftplab-cert-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
  creds = { key: await readFile(path.join(dir, 'k.pem')), cert: await readFile(path.join(dir, 'c.pem')) };
  await rm(dir, { recursive: true, force: true });
} catch { creds = null; }
const needTls = { skip: creds ? false : 'openssl indisponible' };

async function workspace() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ftplab-ws-'));
  const resolveLocal = (p) => { const t = path.resolve(root, p); if (path.relative(root, t).startsWith('..') || path.isAbsolute(path.relative(root, t))) throw Object.assign(new Error('hors dossier'), { code: 'path_outside_root' }); return t; };
  return { root, resolveLocal };
}
const labFor = (ws, extra = {}) => new FtpLab({ resolveLocal: ws.resolveLocal, autoriserReseauPrive: true, ...extra });
const call = (lab) => async (id, ...args) => (await executeFtpLabCommand(lab, id, args)).value;

test('analyse : réponses, PASV/EPSV, chemins', () => {
  const p = new ReplyParser();
  assert.deepEqual(p.push('220-Bienvenue\r\n220 Prêt\r\n331 Mot de passe\r\n').map((r) => r.code), [220, 331]);
  assert.equal(parseEpsv('229 Entering Extended Passive Mode (|||6446|)'), 6446);
  assert.equal(parsePasv('227 Entering Passive Mode (10,0,0,5,19,137)'), 19 * 256 + 137);
  assert.throws(() => parsePasv('227 n’importe quoi'), { code: 'reponse_invalide' });
  assert.equal(parsePath('"/a ""b""" cwd'), '/a "b"');
});

test('analyse : listings MLSD, LIST Unix et DOS', () => {
  const m = parseListing('type=file;size=12;modify=20260304050607; a b.txt\r\ntype=dir;modify=20260101000000; sous\r\ntype=cdir; .\r\n', 'mlsd');
  assert.deepEqual(m.map((e) => [e.nom, e.type, e.taille]), [['a b.txt', 'fichier', 12], ['sous', 'dossier', 0]]);
  assert.equal(m[0].modifie, '2026-03-04T05:06:07.000Z');
  const u = parseListing('total 8\r\n-rw-r--r--   1 ftp ftp   1234 Mar  4  2026 rapport final.pdf\r\ndrwxr-xr-x   2 ftp ftp   4096 Jan  1  2026 dossier\r\nlrwxrwxrwx 1 ftp ftp 5 Jan 1 2026 lien -> cible\r\n', 'list');
  assert.deepEqual(u.map((e) => [e.nom, e.type, e.taille]), [['rapport final.pdf', 'fichier', 1234], ['dossier', 'dossier', 0], ['lien', 'lien', 5]]);
  assert.equal(u[2].cible, 'cible');
  const d = parseListing('03-04-26  01:30PM       <DIR>          Docs\r\n03-04-26  01:30PM                 99 note.txt\r\n', 'list');
  assert.deepEqual(d.map((e) => [e.nom, e.type, e.taille]), [['Docs', 'dossier', 0], ['note.txt', 'fichier', 99]]);
  assert.equal(d[1].modifie, '2026-03-04T13:30:00.000Z');
});

test('validation : injection de commande, hôte, réseau privé', () => {
  for (const bad of ['a\r\nDELE x', 'a\nb', 'a\0b']) assert.throws(() => checkLine(bad, 'chemin'), { code: 'argument_invalide' });
  assert.equal(checkHost('ftp.example.org'), 'ftp.example.org');
  for (const bad of ['ftp://x.org', 'user@host', 'host/chemin', '', 'ho st']) assert.throws(() => checkHost(bad));
  assert.equal(isPrivateAddress('192.168.1.2'), true); assert.equal(isPrivateAddress('8.8.8.8'), false); assert.equal(isPrivateAddress('::1'), true);
});

test('réseau privé refusé par défaut', async () => {
  const srv = await startMockFtp();
  try {
    await assert.rejects(new FtpClient({ hote: '127.0.0.1', port: srv.port, securite: 'aucune' }).connect({ utilisateur: 'alice', motDePasse: 's3cret' }), { code: 'adresse_privee_refusee' });
    await assert.rejects(new FtpClient({ hote: 'localhost', port: srv.port, securite: 'aucune' }).connect({}), { code: 'adresse_privee_refusee' });
  } finally { await srv.close(); }
});

test('FTP en clair : session complète (listing, lecture, écriture, dossiers, renommage, suppression)', async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ files: { '/hello.txt': 'bonjour ftp', '/docs/a.txt': 'A' }, dirs: ['/docs'] });
  const lab = labFor(ws); const f = call(lab);
  try {
    const s = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    assert.match(s.session, /^[0-9a-f-]{36}$/); assert.equal(s.chiffre, false); assert.equal(s.repertoire, '/');
    assert.ok(s.fonctions.includes('MLSD'));
    assert.ok(!JSON.stringify(s).includes('s3cret'));
    const list = await f('ftp-lister', s.session);
    assert.deepEqual(list.map((e) => e.nom).sort(), ['docs', 'hello.txt']);
    assert.equal(await f('ftp-taille', s.session, 'hello.txt'), 11);
    assert.equal(await f('ftp-modifie-le', s.session, 'hello.txt'), '2026-03-04T05:06:07.000Z');
    assert.equal(await f('ftp-lire-texte', s.session, 'hello.txt'), 'bonjour ftp');
    assert.equal(await f('ftp-aller-a', s.session, 'docs'), '/docs');
    assert.deepEqual((await f('ftp-lister', s.session)).map((e) => e.nom), ['a.txt']);
    await f('ftp-aller-a', s.session, '/');
    assert.equal((await f('ftp-ecrire-texte', s.session, 'nouveau é.txt', 'héllo')).octets, 6);
    assert.equal(await f('ftp-lire-texte', s.session, 'nouveau é.txt'), 'héllo');
    await writeFile(path.join(ws.root, 'up.bin'), Buffer.from([1, 2, 3, 4, 5]));
    assert.equal((await f('ftp-televerser', s.session, 'up.bin', 'up.bin')).octets, 5);
    assert.deepEqual([...srv.files.get('/up.bin').data], [1, 2, 3, 4, 5]);
    assert.equal(await f('ftp-creer-dossier', s.session, 'neuf'), '/neuf');
    await f('ftp-renommer', s.session, 'up.bin', 'neuf/renomme.bin');
    assert.ok(srv.files.has('/neuf/renomme.bin') && !srv.files.has('/up.bin'));
    await assert.rejects(f('ftp-supprimer-dossier', s.session, 'neuf'), { code: 'reponse_ftp' });
    await f('ftp-supprimer', s.session, 'neuf/renomme.bin');
    await f('ftp-supprimer-dossier', s.session, 'neuf');
    assert.ok(!srv.dirs.has('/neuf'));
    assert.equal(typeof (await f('ftp-ping', s.session)).ms, 'number');
    assert.equal((await f('ftp-sessions')).length, 1);
    assert.equal((await f('ftp-etat', s.session)).repertoire, '/');
    await f('ftp-deconnecter', s.session);
    await assert.rejects(f('ftp-etat', s.session), { code: 'session_inconnue' });
    // le mot de passe n'apparaît que dans PASS, masqué dans le journal du faux serveur
    assert.ok(srv.log.includes('PASS ***'));
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('téléchargement : confiné, sans écrasement par défaut, sans fichier partiel', async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ files: { '/data.bin': 'x'.repeat(5000) } });
  const lab = labFor(ws); const f = call(lab);
  try {
    const { session } = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    const r = await f('ftp-telecharger', session, 'data.bin', 'copie.bin');
    assert.equal(r.octets, 5000); assert.equal((await readFile(path.join(ws.root, 'copie.bin'))).length, 5000);
    await assert.rejects(f('ftp-telecharger', session, 'data.bin', 'copie.bin'), { code: 'fichier_existe' });
    assert.equal((await f('ftp-telecharger', session, 'data.bin', 'copie.bin', { ecraser: true })).octets, 5000);
    await assert.rejects(f('ftp-telecharger', session, 'data.bin', '../evasion.bin'), { code: 'path_outside_root' });
    await assert.rejects(f('ftp-telecharger', session, 'absent.bin', 'x.bin'), { code: 'reponse_ftp' });
    assert.deepEqual((await readdir(ws.root)).sort(), ['copie.bin']); // ni x.bin ni .part
    // la session reste utilisable après une erreur serveur
    assert.equal(await f('ftp-taille', session, 'data.bin'), 5000);
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('limite de taille : transfert interrompu, session fermée, aucun fichier laissé', async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ files: { '/gros.bin': 'y'.repeat(4000) } });
  const lab = labFor(ws, { maxOctets: 1000 }); const f = call(lab);
  try {
    const { session } = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    await assert.rejects(f('ftp-telecharger', session, 'gros.bin', 'g.bin'), { code: 'fichier_trop_volumineux' });
    assert.deepEqual(await readdir(ws.root), []);
    await assert.rejects(f('ftp-etat', session), { code: 'session_inconnue' });
    const again = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    await writeFile(path.join(ws.root, 'big.bin'), 'z'.repeat(2000));
    await assert.rejects(f('ftp-televerser', again.session, 'big.bin', 'big.bin'), { code: 'fichier_trop_volumineux' });
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('authentification refusée, TLS requis sans repli en clair, anonyme', async () => {
  const srv = await startMockFtp();
  const lab = labFor(await workspace()); const f = call(lab);
  try {
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice', 'mauvais', { port: srv.port, securite: 'aucune' }), (e) => e.code === 'authentification_refusee' && !e.message.includes('mauvais'));
    // défaut = TLS explicite ; le serveur ne le propose pas → refus, et le mot de passe n'a jamais été envoyé
    srv.log.length = 0;
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port }), { code: 'tls_refuse' });
    assert.ok(!srv.log.some((l) => l.startsWith('USER') || l.startsWith('PASS')));
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'x' }), { code: 'securite_invalide' });
    // sans utilisateur : connexion anonyme (refusée par ce faux serveur, mais tentée)
    srv.log.length = 0;
    await assert.rejects(f('ftp-connecter', '127.0.0.1', undefined, undefined, { port: srv.port, securite: 'aucune' }), { code: 'authentification_refusee' });
    assert.ok(srv.log.includes('USER anonymous'));
  } finally { await lab.closeAll(); await srv.close(); }
});

test('injection : un retour à la ligne dans un chemin est refusé avant tout envoi', async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ files: { '/a.txt': 'a' } });
  const lab = labFor(ws); const f = call(lab);
  try {
    const { session } = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    srv.log.length = 0;
    await assert.rejects(f('ftp-supprimer', session, 'a.txt\r\nDELE b'), { code: 'argument_invalide' });
    await assert.rejects(f('ftp-lister', session, '/\nQUIT'), { code: 'argument_invalide' });
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice\r\nSITE', 'x', { port: srv.port, securite: 'aucune' }), { code: 'argument_invalide' });
    assert.ok(!srv.log.some((l) => /DELE|QUIT|SITE/.test(l)), `commandes injectées : ${srv.log}`);
    assert.ok(srv.files.has('/a.txt'));
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('PASV : l’adresse annoncée par le serveur est ignorée ; LIST sans MLSD', async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ files: { '/x.txt': 'contenu' }, pasvOnly: true, mlsd: false });
  const lab = labFor(ws); const f = call(lab);
  try {
    const { session, fonctions } = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    assert.ok(!fonctions.includes('MLSD'));
    assert.equal(await f('ftp-lire-texte', session, 'x.txt'), 'contenu'); // le faux PASV annonce 10.0.0.5 : jamais contacté
    const l = await f('ftp-lister', session);
    assert.deepEqual(l.map((e) => [e.nom, e.type, e.taille]), [['x.txt', 'fichier', 7]]);
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('FTPS explicite : certificat vérifié par défaut, accepté si désactivé, données chiffrées', needTls, async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ tlsCreds: creds, files: { '/s.txt': 'secret chiffré' }, requireTls: true });
  const lab = labFor(ws); const f = call(lab);
  try {
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port }), { code: 'tls_echec' }); // auto-signé refusé
    assert.ok(!srv.log.some((l) => l.startsWith('USER')));
    const s = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, verifierCertificat: false });
    assert.equal(s.chiffre, true); assert.equal(s.securite, 'explicite');
    assert.ok(srv.log.includes('PROT P'));
    assert.equal(await f('ftp-lire-texte', s.session, 's.txt'), 'secret chiffré');
    assert.deepEqual((await f('ftp-lister', s.session)).map((e) => e.nom), ['s.txt']);
    await f('ftp-ecrire-texte', s.session, 't.txt', 'envoi chiffré');
    assert.equal(srv.files.get('/t.txt').data.toString(), 'envoi chiffré');
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('FTPS implicite (port 990 simulé)', needTls, async () => {
  const ws = await workspace();
  const srv = await startMockFtp({ tlsCreds: creds, implicit: true, files: { '/i.txt': 'implicite' } });
  const lab = labFor(ws); const f = call(lab);
  try {
    const s = await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'implicite', verifierCertificat: false });
    assert.equal(s.chiffre, true);
    assert.equal(await f('ftp-lire-texte', s.session, 'i.txt'), 'implicite');
  } finally { await lab.closeAll(); await srv.close(); await rm(ws.root, { recursive: true, force: true }); }
});

test('sessions : limite et commandes inconnues', async () => {
  const srv = await startMockFtp();
  const lab = labFor(await workspace()); const f = call(lab);
  try {
    for (let i = 0; i < 8; i++) await f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' });
    await assert.rejects(f('ftp-connecter', '127.0.0.1', 'alice', 's3cret', { port: srv.port, securite: 'aucune' }), { code: 'trop_de_sessions' });
    await assert.rejects(call(lab)('ftp-inexistante'), { code: 'command_unavailable' });
    await assert.rejects(f('ftp-lister'), { code: 'argument_manquant' });
  } finally { await lab.closeAll(); await srv.close(); }
});

test('manifeste : 19 commandes, 4 langues, 3 permissions', () => {
  const m = buildManifest();
  assert.equal(m.commands.length, 19); assert.equal(COMMANDS.length, COMMAND_IDS.length);
  assert.deepEqual(m.permissions, ['ftp.connect', 'ftp.read', 'ftp.write']);
  for (const c of m.commands) { assert.match(c.id, /^ftp-/); for (const l of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[l], `${c.id} ${l}`); assert.ok(m.permissions.includes(c.permission)); }
});
