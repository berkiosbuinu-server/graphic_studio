import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { executeExtraSystemCommand, EXTRA_SYSTEM_COMMANDS } from '../system-commands-extra.mjs';
import { SECURITY_ADVANCED_COMMANDS } from '../security-advanced.mjs';
import { SYSTEM_COMMAND_REGISTRY } from '../system-command-registry.mjs';

const VAULT_KEY = 'cle-de-coffre-de-test-0123456789';
async function withRoot(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-sec-'));
  const run = (cmd, args = [], options = {}) => executeExtraSystemCommand(cmd, args, { root, options });
  try { await fn(run, root); } finally { await rm(root, { recursive: true, force: true }); }
}
const rejects = (promise, code) => assert.rejects(promise, (e) => e.code === code, `code attendu : ${code}`);
const SECRET = 'phrase-secrete-de-test-tres-longue-0123456789';

test('les 21 commandes de sécurité avancée sont enregistrées avec la permission attendue', () => {
  assert.equal(SECURITY_ADVANCED_COMMANDS.length, 21);
  const byId = new Map(SYSTEM_COMMAND_REGISTRY.map((c) => [c.id, c]));
  for (const id of SECURITY_ADVANCED_COMMANDS) {
    assert.ok(EXTRA_SYSTEM_COMMANDS.includes(id), id);
    assert.match(byId.get(id).permission, /^(security\.(crypto|vault|session|audit|generate)|network\.read)$/, id);
  }
});

test('AES-GCM : aller-retour, contexte lié, clé fausse et altération refusées, chiffrés différents à chaque appel', () => withRoot(async (run) => {
  const c1 = (await run('chiffrer-symetrique', ['Bonjour é€', SECRET, 'ctx'])).value;
  const c2 = (await run('chiffrer-symetrique', ['Bonjour é€', SECRET, 'ctx'])).value;
  assert.notEqual(c1, c2);
  assert.equal((await run('dechiffrer-symetrique', [c1, SECRET, 'ctx'])).value, 'Bonjour é€');
  await rejects(run('dechiffrer-symetrique', [c1, SECRET, 'autre']), 'decryption_failed');
  await rejects(run('dechiffrer-symetrique', [c1, SECRET + 'x', 'ctx']), 'decryption_failed');
  const tampered = c1.slice(0, -2) + (c1.endsWith('AA') ? 'BB' : 'AA');
  await rejects(run('dechiffrer-symetrique', [tampered, SECRET, 'ctx']), 'decryption_failed');
  await rejects(run('dechiffrer-symetrique', ['pas-un-chiffre', SECRET]), 'invalid_ciphertext');
  await rejects(run('chiffrer-symetrique', ['x', 'court']), 'weak_secret');
}));

test('signatures : HMAC, ECDSA P-256, RSA-PSS et RSA PKCS#1 (valide, donnée modifiée, mauvaise clé)', () => withRoot(async (run) => {
  const h = await run('signer-donnee', ['message', SECRET]);
  assert.equal(h.algorithme, 'hmac-sha256');
  assert.equal((await run('verifier-signature', ['message', h.value, SECRET])).value, true);
  assert.equal((await run('verifier-signature', ['message!', h.value, SECRET])).value, false);
  assert.equal((await run('verifier-signature', ['message', h.value, SECRET + 'x'])).value, false);
  assert.equal((await run('verifier-signature', ['message', 'pas valide', SECRET])).value, false);
  const ec = await run('cle-signature-generer', ['ecdsa']);
  const other = await run('cle-signature-generer', ['ecdsa']);
  const sig = (await run('signer-donnee', ['données', ec.privee, 'ecdsa-p256'])).value;
  assert.equal((await run('verifier-signature', ['données', sig, ec.publique, 'ecdsa-p256'])).value, true);
  assert.equal((await run('verifier-signature', ['données', sig, other.publique, 'ecdsa-p256'])).value, false);
  assert.equal((await run('verifier-signature', ['donnees', sig, ec.publique, 'ecdsa-p256'])).value, false);
  await rejects(run('signer-donnee', ['x', ec.privee, 'rsa-pss-sha256']), 'invalid_key');
  await rejects(run('signer-donnee', ['x', 'pas une clé', 'ecdsa-p256']), 'invalid_key');
  await rejects(run('signer-donnee', ['x', SECRET, 'md5']), 'invalid_algorithm');
  const rsa = await run('cle-signature-generer', ['rsa']);
  for (const algo of ['rsa-pss-sha256', 'rsa-sha256']) {
    const s = (await run('signer-donnee', ['données', rsa.privee, algo])).value;
    assert.equal((await run('verifier-signature', ['données', s, rsa.publique, algo])).value, true, algo);
    assert.equal((await run('verifier-signature', ['autres', s, rsa.publique, algo])).value, false, algo);
  }
}));

test('coffre : verrouillé sans clé, chiffré sur disque, relecture, remplacement, mauvaise clé', () => withRoot(async (run, root) => {
  const prev = process.env.BERKIOS_VAULT_KEY; delete process.env.BERKIOS_VAULT_KEY;
  try {
    await rejects(run('secret-ecrire', ['api', 'valeur']), 'vault_locked');
    const opts = { vaultKey: VAULT_KEY };
    assert.equal((await run('secret-ecrire', ['api.cle', 'sk-très-secret', ], opts)).remplace, false);
    assert.equal((await run('secret-ecrire', ['api.cle', 'nouvelle valeur'], opts)).remplace, true);
    assert.equal((await run('secret-lire', ['api.cle'], opts)).value, 'nouvelle valeur');
    const onDisk = await readFile(path.join(root, '.berkios', 'vault.json'), 'utf8');
    assert.ok(!onDisk.includes('nouvelle valeur') && !onDisk.includes('api.cle'));
    await rejects(run('secret-lire', ['absent'], opts), 'secret_not_found');
    await rejects(run('secret-lire', ['api.cle'], { vaultKey: VAULT_KEY + 'x' }), 'vault_locked');
    await rejects(run('secret-lire', ['../evil'], opts), 'invalid_argument');
    // écritures concurrentes : aucune perte
    await Promise.all(Array.from({ length: 8 }, (_, i) => run('secret-ecrire', [`c${i}`, String(i)], opts)));
    for (let i = 0; i < 8; i++) assert.equal((await run('secret-lire', [`c${i}`], opts)).value, String(i));
  } finally { if (prev !== undefined) process.env.BERKIOS_VAULT_KEY = prev; }
}));

test('JWT : génération, vérification, expiration, altération, algorithme none, renouvellement', () => withRoot(async (run) => {
  const gen = await run('jeton-generer', [JSON.stringify({ sub: 'alice', role: 'admin' }), SECRET, '60']);
  const ok = await run('jeton-verifier', [gen.value, SECRET]);
  assert.equal(ok.value, true); assert.equal(ok.charge.sub, 'alice');
  assert.equal((await run('jeton-verifier', [gen.value, SECRET + 'x'])).raison, 'signature');
  const [h, p, s] = gen.value.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ ...ok.charge, role: 'root' })).toString('base64url');
  assert.equal((await run('jeton-verifier', [`${h}.${forgedPayload}.${s}`, SECRET])).raison, 'signature');
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  assert.equal((await run('jeton-verifier', [`${none}.${p}.`, SECRET])).value, false);
  assert.equal((await run('jeton-verifier', [`${none}.${p}.${s}`, SECRET])).raison, 'algorithme');
  assert.equal((await run('jeton-verifier', ['n-importe-quoi', SECRET])).raison, 'format');
  await rejects(run('jeton-generer', ['{}', 'court']), 'weak_secret');
  await rejects(run('jeton-generer', ['[1]', SECRET]), 'invalid_argument');
  // expiration : on avance l'horloge
  const realNow = Date.now; Date.now = () => realNow() + 61_000;
  try { assert.equal((await run('jeton-verifier', [gen.value, SECRET])).raison, 'expire'); assert.equal((await run('jeton-renouveler', [gen.value, SECRET])).value, false); }
  finally { Date.now = realNow; }
  const renewed = await run('jeton-renouveler', [gen.value, SECRET, '120']);
  assert.notEqual(renewed.value, gen.value);
  const r = await run('jeton-verifier', [renewed.value, SECRET]);
  assert.equal(r.charge.sub, 'alice'); assert.ok(r.charge.exp - r.charge.iat === 120);
}));

test('sessions applicatives, RBAC avec hiérarchie, verrouillage de compte', () => withRoot(async (run) => {
  const s = await run('session-creer', ['alice', 'editeur,lecteur', '600']);
  assert.equal(s.value.length >= 32, true);
  const v = await run('session-verifier', [s.value]);
  assert.deepEqual([v.value, v.utilisateur, v.roles], [true, 'alice', ['editeur', 'lecteur']]);
  assert.equal((await run('role-verifier', [s.value, 'editeur'])).value, true);
  assert.equal((await run('role-verifier', [s.value, 'admin'])).value, false);
  const hierarchy = JSON.stringify({ admin: ['editeur'], editeur: ['lecteur', 'admin'] }); // cycle volontaire
  assert.equal((await run('role-verifier', ['admin', 'lecteur', hierarchy])).value, true);
  assert.equal((await run('role-verifier', ['lecteur', 'editeur', hierarchy])).value, false);
  await rejects(run('role-verifier', ['a b', 'x']), 'invalid_argument');
  // verrouillage : session invalidée, création refusée, statut, déverrouillage
  const lock = await run('verrouiller-compte', ['Alice', 'verrouiller', '300', 'tentatives suspectes']);
  assert.equal(lock.value, true); assert.equal(lock.raison, 'tentatives suspectes');
  assert.equal((await run('session-verifier', [s.value])).value, false);
  await rejects(run('session-creer', ['alice']), 'account_locked');
  assert.equal((await run('verrouiller-compte', ['alice', 'statut'])).value, true);
  assert.equal((await run('verrouiller-compte', ['alice', 'deverrouiller'])).value, true);
  assert.equal((await run('verrouiller-compte', ['alice', 'statut'])).value, false);
  const s2 = await run('session-creer', ['alice']);
  assert.equal((await run('session-detruire', [s2.value])).value, true);
  assert.equal((await run('session-detruire', [s2.value])).value, false);
  assert.equal((await run('session-verifier', [s2.value])).value, false);
  await rejects(run('verrouiller-compte', ['alice', 'bannir']), 'invalid_argument');
}));

test('le verrouillage de compte bloque aussi Passo (authentification et changement de mot de passe)', () => withRoot(async (run) => {
  await run('passo-utilisateur-enregistrer', ['erwan', 'MonSecretFort2026!']);
  assert.equal((await run('passo-authentifier', ['erwan', 'MonSecretFort2026!'])).value.ok, true);
  await run('verrouiller-compte', ['erwan', 'verrouiller', '60']);
  assert.equal((await run('passo-authentifier', ['erwan', 'MonSecretFort2026!'])).value.ok, false);
  assert.equal((await run('passo-mot-de-passe-changer', ['erwan', 'MonSecretFort2026!', 'AutreSecretFort2027!'])).value.ok, false);
  await run('verrouiller-compte', ['erwan', 'deverrouiller']);
  assert.equal((await run('passo-authentifier', ['erwan', 'MonSecretFort2026!'])).value.ok, true);
}));

test('CSRF : valide pour son contexte, refusé ailleurs, expiré, falsifié', () => withRoot(async (run) => {
  const t = (await run('csrf-generer', ['session-1'])).value;
  assert.equal((await run('csrf-verifier', [t, 'session-1'])).value, true);
  assert.equal((await run('csrf-verifier', [t, 'session-2'])).value, false);
  assert.equal((await run('csrf-verifier', [t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A'), 'session-1'])).value, false);
  assert.equal((await run('csrf-verifier', ['x.y', 'session-1'])).value, false);
  const realNow = Date.now; Date.now = () => realNow() + 10_000;
  try { assert.equal((await run('csrf-verifier', [t, 'session-1', '5'])).value, false); assert.equal((await run('csrf-verifier', [t, 'session-1', '60'])).value, true); }
  finally { Date.now = realNow; }
}));

test('limiter-tentatives : fenêtre glissante, refus non cumulatifs, clés indépendantes', () => withRoot(async (run) => {
  const realNow = Date.now; let t = realNow(); Date.now = () => t;
  try {
    for (let i = 0; i < 3; i++) assert.equal((await run('limiter-tentatives', ['ip:1', '3', '60'])).value, true);
    const denied = await run('limiter-tentatives', ['ip:1', '3', '60']);
    assert.deepEqual([denied.value, denied.restant], [false, 0]); assert.ok(denied.reinitialiseDansSecondes > 0 && denied.reinitialiseDansSecondes <= 60);
    assert.equal((await run('limiter-tentatives', ['ip:2', '3', '60'])).value, true);
    t += 61_000;
    assert.equal((await run('limiter-tentatives', ['ip:1', '3', '60'])).value, true);
    await rejects(run('limiter-tentatives', ['k', '0', '60']), 'invalid_argument');
  } finally { Date.now = realNow; }
}));

test('audit : chaîne d\'empreintes, lecture, détection d\'altération, secrets masqués', () => withRoot(async (run, root) => {
  await run('audit-securite', ['ecrire', 'connexion.reussie', JSON.stringify({ utilisateur: 'alice', mot_de_passe: 'hunter2-hunter2', note: 'mail bob@example.com' }), 'info']);
  await run('audit-securite', ['ecrire', 'compte.verrouille', 'texte libre', 'alert']);
  await run('audit-securite', ['ecrire', 'export.donnees']);
  const lu = (await run('audit-securite', ['lire', '', '2'])).value;
  assert.equal(lu.length, 2); assert.equal(lu[1].n, 3);
  assert.deepEqual(await run('audit-securite', ['verifier']), { value: true, entrees: 3, premiereErreur: null });
  const file = path.join(root, '.berkios', 'audit-securite.jsonl');
  const raw = await readFile(file, 'utf8');
  assert.ok(!raw.includes('hunter2') && !raw.includes('bob@example.com') && raw.includes('[EMAIL]') && raw.includes('[MASQUE]'));
  await writeFile(file, raw.replace('compte.verrouille', 'compte.deverrouille'));
  const bad = await run('audit-securite', ['verifier']);
  assert.deepEqual([bad.value, bad.premiereErreur], [false, 2]);
  await rejects(run('audit-securite', ['ecrire', 'x y']), 'invalid_argument');
  await rejects(run('audit-securite', ['ecrire', 'ok', '', 'grave']), 'invalid_argument');
}));

test('masquer-donnee : types courants, faux positifs évités, filtre par type', () => withRoot(async (run) => {
  const input = 'Écrire à jean.dupont@exemple.fr ou +33 6 12 34 56 78. IBAN FR76 3000 6000 0112 3456 7890 189, carte 4111 1111 1111 1111, IP 192.168.1.20, date 2026-10-30, NIR 1 84 12 76 451 089 46, Bearer abcdefghijklmnopqrstuvwxyz123456';
  const r = await run('masquer-donnee', [input]);
  for (const label of ['[EMAIL]', '[TELEPHONE]', '[IBAN]', '[CARTE]', '[IP]', '[NIR]', '[SECRET]']) assert.ok(r.value.includes(label), `${label} absent : ${r.value}`);
  assert.ok(r.value.includes('2026-10-30'));
  assert.ok(!/jean\.dupont|4111|abcdefghij/.test(r.value));
  assert.equal(r.total, Object.values(r.masques).reduce((a, b) => a + b, 0));
  assert.equal((await run('masquer-donnee', ['Version 1234 5678 9012 3456 et x@y.fr'])).masques.carte, undefined); // Luhn invalide
  const only = await run('masquer-donnee', ['a@b.fr et 192.168.0.1', 'email']);
  assert.equal(only.value, '[EMAIL] et 192.168.0.1');
  await rejects(run('masquer-donnee', ['x', 'inconnu']), 'invalid_argument');
}));

test('certificat-verifier : épinglage TLS contre un serveur local auto-signé', async (t) => {
  let pem;
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-tls-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'pipe' });
    pem = { key: await readFile(path.join(dir, 'k.pem')), cert: await readFile(path.join(dir, 'c.pem')) };
  } catch { t.skip('openssl indisponible'); await rm(dir, { recursive: true, force: true }); return; }
  const server = tls.createServer(pem, (s) => s.end());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const fingerprint = createHash('sha256').update(new (await import('node:crypto')).X509Certificate(pem.cert).raw).digest('hex');
  try {
    await withRoot(async (run) => {
      await rejects(run('certificat-verifier', [`https://127.0.0.1:${port}`]), 'private_address_blocked');
      const lan = { allowPrivateNetwork: true };
      const strict = await run('certificat-verifier', [`https://127.0.0.1:${port}`, fingerprint], lan);
      assert.equal(strict.empreinte, fingerprint); assert.equal(strict.empreinteCorrespond, true);
      assert.equal(strict.chaineValide, false); assert.equal(strict.value, false); // auto-signé : chaîne non approuvée
      const pinned = await run('certificat-verifier', [`https://127.0.0.1:${port}`, fingerprint.toUpperCase().match(/../g).join(':'), '', 'non'], lan);
      assert.equal(pinned.value, true);
      const wrong = await run('certificat-verifier', [`127.0.0.1:${port}`, '00'.repeat(32), undefined, 'non'], lan);
      assert.deepEqual([wrong.value, wrong.empreinteCorrespond], [false, false]);
      await rejects(run('certificat-verifier', ['http://example.com', fingerprint], lan), 'invalid_url');
      await rejects(run('certificat-verifier', [`https://127.0.0.1:${port}`, 'zz'], lan), 'invalid_fingerprint');
    });
  } finally { server.close(); await rm(dir, { recursive: true, force: true }); }
});
