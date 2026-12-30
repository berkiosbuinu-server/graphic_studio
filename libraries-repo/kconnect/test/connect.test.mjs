import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import dgram from 'node:dgram';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { KPartageRuntime } from '../../kpartage/src/index.mjs';
import { KConnect, FrameReader, encodeFrame, isPrivateAddress, classifyInterface, broadcastOf, checkEndpoint, liaisonInstructions, LIAISON_TYPES, listLiaisons, executeKConnectCommand, getKConnect, arreterKConnect } from '../src/index.mjs';

const dirs = [];
const live = [];
test.after(async () => { for (const k of live) await k.arreter().catch(() => {}); dirs.forEach((d) => rmSync(d, { recursive: true, force: true })); });
const tmp = () => { const d = mkdtempSync(path.join(tmpdir(), 'kconnect-')); dirs.push(d); return d; };

/** Un appareil : runtime KPartage + KConnect sur boucle locale (TCP/UDP éphémères). */
async function device(nom, { visible = false } = {}) {
  const rt = new KPartageRuntime({ workspace: tmp(), nom });
  const cibles = [];
  rt.kconnectOptions = { cibles, intervalMs: 40 };
  const kc = getKConnect(rt);
  live.push(kc);
  await kc.demarrer({ port: 0, udpPort: 0, visible });
  return { rt, kc, eng: rt.engine, cibles, nom };
}
const link = (a, b) => { a.cibles.push({ adresse: '127.0.0.1', port: b.kc.etat().udp }); b.cibles.push({ adresse: '127.0.0.1', port: a.kc.etat().udp }); };
const until = async (fn, ms = 3000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 20)); } };

/** Deux appareils découverts, appairés, vérifiés. A est « visible », B ouvre l'appairage. */
async function pairedPair() {
  const a = await device('Alice', { visible: true }), b = await device('Bob', { visible: true });
  link(a, b);
  const codeSurA = new Promise((res) => b.kc.once('appairage-recu', (d) => res(d.codeAppairage)));
  b.kc.ouvrirAppairage(60);
  const voisin = (await until(async () => (await a.kc.rechercher(150)).find((v) => v.id === b.eng.id)));
  const surA = await a.kc.appairer(voisin.id);
  const codeB = await codeSurA;
  assert.equal(surA.codeAppairage, codeB, 'même code des deux côtés');
  a.eng.confirmerAppareil(b.eng.id, codeB); b.eng.confirmerAppareil(a.eng.id, surA.codeAppairage);
  return { a, b };
}

test('trames : aller-retour, morceaux, limites', () => {
  const r = new FrameReader(1000);
  const buf = encodeFrame({ t: 'ping', x: 'é' });
  assert.deepEqual(r.push(buf.subarray(0, 3)), []);
  assert.deepEqual(r.push(buf.subarray(3)), [{ t: 'ping', x: 'é' }]);
  assert.deepEqual(new FrameReader().push(Buffer.concat([buf, buf])).length, 2);
  const big = Buffer.alloc(4); big.writeUInt32BE(5000);
  assert.throws(() => new FrameReader(1000).push(big), (e) => e.code === 'trame_invalide');
  assert.throws(() => new FrameReader().push(Buffer.alloc(4)), (e) => e.code === 'trame_invalide');
  assert.throws(() => new FrameReader().push(Buffer.concat([Buffer.from([0, 0, 0, 3]), Buffer.from('abc')])), (e) => e.code === 'trame_invalide');
  assert.throws(() => encodeFrame({ a: 'x'.repeat(3 * 1024 * 1024) }), (e) => e.code === 'trame_trop_grande');
});

test('adresses : réseau local accepté, public et noms d\'hôte refusés', () => {
  for (const ok of ['10.1.2.3', '127.0.0.1', '172.16.0.1', '172.31.255.1', '192.168.1.5', '169.254.1.1', '::1', 'fe80::1', 'fd00::1', '::ffff:192.168.0.2']) assert.equal(isPrivateAddress(ok), true, ok);
  for (const no of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '192.169.0.1', '2001:db8::1', 'example.com', '', null, '100.64.0.1']) assert.equal(isPrivateAddress(no), false, String(no));
  assert.throws(() => checkEndpoint('8.8.8.8', 80), (e) => e.code === 'adresse_publique');
  assert.throws(() => checkEndpoint('example.com', 80), (e) => e.code === 'adresse_invalide');
  assert.throws(() => checkEndpoint('127.0.0.1', 70000), (e) => e.code === 'port_invalide');
  assert.deepEqual(checkEndpoint('8.8.8.8', 80, { allowPublic: true }), { adresse: '8.8.8.8', port: 80 });
});

test('liaisons : classification estimée, diffusion, instructions honnêtes', () => {
  assert.equal(classifyInterface('wlan0', '192.168.1.5').type, 'wifi');
  assert.equal(classifyInterface('Wi-Fi', '192.168.1.5').type, 'wifi');
  assert.equal(classifyInterface('eth0', '10.0.0.5').type, 'ethernet');
  assert.equal(classifyInterface('p2p-wlan0-0', '192.168.49.1').type, 'wifi-direct');
  assert.equal(classifyInterface('bnep0', '192.168.44.1').type, 'bluetooth');
  assert.equal(classifyInterface('wlan0', '192.168.43.5').type, 'hotspot');
  assert.equal(classifyInterface('Ethernet 2', '192.168.137.1').type, 'hotspot');
  assert.equal(classifyInterface('lo5', '10.0.0.1').type, 'inconnue');
  assert.equal(broadcastOf('192.168.1.37', '255.255.255.0'), '192.168.1.255');
  assert.equal(broadcastOf('10.1.2.3', '255.255.0.0'), '10.1.255.255');
  assert.ok(listLiaisons({ wlan0: [{ family: 'IPv4', address: '192.168.1.2', netmask: '255.255.255.0', internal: false }], lo: [{ family: 'IPv4', address: '127.0.0.1', netmask: '255.0.0.0', internal: true }] }).every((l) => l.estime && l.interface === 'wlan0'));
  assert.deepEqual(LIAISON_TYPES.map((t) => liaisonInstructions(t).statut), ['disponible', 'disponible', 'indirect', 'indirect', 'hote-requis']);
  assert.equal(liaisonInstructions('bluetooth').statut, 'hote-requis');
  assert.match(liaisonInstructions('hotspot').limite, /commande système/);
  assert.throws(() => liaisonInstructions('lora'), (e) => e.code === 'type_invalide');
});

test('découverte : invisible par défaut, visible après activation', async () => {
  const a = await device('Alice'), b = await device('Bob');
  link(a, b);
  assert.equal(a.kc.etat().visible, false);
  assert.equal((await b.kc.rechercher(300)).length, 0, 'un appareil invisible ne répond pas');
  a.kc.setVisible(true);
  const found = await until(async () => (await b.kc.rechercher(150)).find((v) => v.id === a.eng.id));
  assert.equal(found.nom, 'Alice'); assert.equal(found.confiance, 'inconnu'); assert.equal(found.connu, false);
  assert.match(found.empreinte, /^([0-9a-f]{4} ){7}[0-9a-f]{4}$/);
  a.kc.setVisible(false);
});

test('appairage réseau : fenêtre obligatoire, même code, puis partage chiffré de bout en bout', async () => {
  const a = await device('Alice', { visible: true }), b = await device('Bob', { visible: true });
  link(a, b);
  const voisin = await until(async () => (await a.kc.rechercher(150)).find((v) => v.id === b.eng.id));
  await assert.rejects(() => a.kc.appairer(voisin.id), (e) => e.code === 'appairage_ferme' || e.code === 'appairage_refuse');
  assert.equal(b.eng.appareils().length, 0, 'rien n\'est enregistré sans fenêtre ouverte');
  b.kc.ouvrirAppairage(60);
  const surA = await a.kc.appairer(voisin.id);
  assert.match(surA.codeAppairage, /^\d{3} \d{3}$/);
  const surB = b.eng.appareil(a.eng.id);
  assert.equal(surB.codeAppairage, surA.codeAppairage);
  assert.equal(a.eng.confirmerAppareil(b.eng.id, surB.codeAppairage).verifie, true);
  assert.equal(b.eng.confirmerAppareil(a.eng.id, surA.codeAppairage).verifie, true);
  assert.equal((await a.kc.ping(b.eng.id)).ok, true);

  b.eng.activerReception('tous');
  const offre = a.eng.creerOffre({ items: [await a.eng.elementTexte('Salut par KConnect 📡')], vers: b.eng.id });
  const res = await a.eng.envoyerOffre(offre.id);
  assert.equal(res.livree, true, JSON.stringify(res.livraison));
  const [recu] = b.eng.recus();
  assert.equal(recu.confiance, 'verifie');
  assert.deepEqual(b.eng.lireTextes(recu.id).map((t) => t.contenu), ['Salut par KConnect 📡']);
  await b.eng.accepter(recu.id);
  assert.equal((await a.eng.attendreStatut(offre.id, 'terminee')).statut, 'terminee');

  // Réception coupée : le refus remonte jusqu'à l'expéditeur par le canal chiffré.
  b.eng.desactiverReception();
  const o2 = a.eng.creerOffre({ items: [await a.eng.elementTexte('refusé')], vers: b.eng.id });
  const r2 = await a.eng.envoyerOffre(o2.id);
  assert.equal(r2.livraison.code, 'reception_inactive');
});

test('chiffrement : un faux point d\'accès ne voit que du chiffré et ne peut pas répondre', async () => {
  const { a, b } = await pairedPair();
  b.eng.activerReception('tous');
  const captured = [];
  const spy = net.createServer((s) => { const r = new FrameReader(); s.on('data', (c) => { for (const f of r.push(c)) captured.push(f); s.end(encodeFrame({ ok: true })); }); s.on('error', () => {}); });
  await new Promise((r) => spy.listen(0, '127.0.0.1', r));
  // L'espion se fait passer pour l'adresse de Bob (balise usurpée / DHCP détourné) : on injecte son adresse comme point manuel.
  const spyPort = spy.address().port;
  const fake = net.createServer((s) => { const r = new FrameReader(); s.on('data', (c) => { for (const f of r.push(c)) captured.push(f); s.end(encodeFrame({ ok: true, carte: b.eng.carte() })); }); s.on('error', () => {}); });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  b.kc.setVisible(true);
  await a.kc.ajouterPoint('127.0.0.1', fake.address().port); // carte de Bob servie par l'espion → endpoint détourné
  const secret = 'MOT-DE-PASSE-WIFI-1234';
  const offre = a.eng.creerOffre({ items: [await a.eng.elementTexte(secret)], vers: b.eng.id });
  const res = await a.eng.envoyerOffre(offre.id);
  assert.equal(res.livree, false, 'la réponse non authentifiée de l\'espion est refusée');
  assert.equal(res.livraison.code, 'reponse_non_authentique');
  assert.equal(b.eng.recus().length, 0);
  const envFrame = captured.find((f) => f.t === 'env');
  assert.ok(envFrame?.sealed, 'la trame d\'enveloppe est scellée');
  assert.equal(envFrame.d, undefined);
  assert.equal(JSON.stringify(captured).includes(secret), false, 'le texte ne circule jamais en clair');
  spy.close(); fake.close();
});

test('trames forgées : scellé invalide, enveloppe non signée, longueur géante, JSON invalide', async () => {
  const { a, b } = await pairedPair();
  b.eng.activerReception('tous');
  const ask = (payload, raw) => new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port: b.kc.etat().port }); const r = new FrameReader(); let out = null;
    s.on('connect', () => s.write(raw ?? encodeFrame(payload)));
    s.on('data', (c) => { out = r.push(c)[0] ?? out; });
    s.on('close', () => resolve(out)); s.on('error', () => resolve(out));
  });
  assert.equal((await ask({ t: 'env', de: a.eng.id, sealed: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' })).code, 'dechiffrement_impossible');
  assert.equal((await ask({ t: 'env', de: 'kp_aaaaaaaaaaaaaaaaaaaa', sealed: 'xxxx' })).ok, false);
  assert.equal((await ask({ t: 'env', d: '{"v":1}' })).ok, false);
  const huge = Buffer.alloc(4); huge.writeUInt32BE(0x7fffffff);
  assert.equal(await ask(null, huge), null, 'longueur géante : connexion coupée sans réponse');
  assert.equal(await ask(null, Buffer.concat([Buffer.from([0, 0, 0, 5]), Buffer.from('{pas ')])), null);
  assert.equal((await ask({ t: 'inconnue' })).code, 'requete_inconnue');
  assert.equal((await a.kc.ping(b.eng.id)).ok, true, 'le serveur reste sain');
  assert.equal(b.eng.recus().length, 0);
});

test('balise usurpée : l\'adresse d\'un appareil vérifié ne change qu\'après un ping scellé réussi', async () => {
  const { a, b } = await pairedPair();
  const before = (await a.kc.ping(b.eng.id)).ok;
  assert.equal(before, true);
  const evil = net.createServer((s) => { s.on('data', () => s.end(encodeFrame({ ok: true }))); s.on('error', () => {}); });
  await new Promise((r) => evil.listen(0, '127.0.0.1', r));
  const u = dgram.createSocket('udp4');
  const beacon = Buffer.from(JSON.stringify({ kc: 1, k: 'balise', carte: b.eng.carte(), port: evil.address().port, ts: Date.now() }));
  await new Promise((r) => u.send(beacon, a.kc.etat().udp, '127.0.0.1', r));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await a.kc.ping(b.eng.id)).ok, true, 'adresse de Bob inchangée');
  u.close(); evil.close();
});

test('points manuels : adresse publique, nom d\'hôte, appareil invisible refusés', async () => {
  const a = await device('Alice'), b = await device('Bob');
  await assert.rejects(() => a.kc.ajouterPoint('8.8.8.8', 47600), (e) => e.code === 'adresse_publique');
  await assert.rejects(() => a.kc.ajouterPoint('localhost', 47600), (e) => e.code === 'adresse_invalide');
  await assert.rejects(() => a.kc.ajouterPoint('127.0.0.1', b.kc.etat().port), (e) => e.code === 'invisible');
  b.kc.setVisible(true);
  const v = await a.kc.ajouterPoint('127.0.0.1', b.kc.etat().port);
  assert.equal(v.id, b.eng.id); assert.equal(v.source, 'manuel');
  await assert.rejects(() => a.kc.ajouterPoint('127.0.0.1', 1), (e) => e.code === 'hors_ligne');
});

test('cycle de vie : double démarrage, arrêt, redémarrage, conflit avec le transport simulé', async () => {
  const a = await device('Alice');
  await assert.rejects(() => a.kc.demarrer({ port: 0, udpPort: 0 }), (e) => e.code === 'deja_demarre');
  assert.equal(a.eng.etat().transport, 'kconnect');
  await assert.rejects(() => a.rt.creerSimulation('x'), (e) => e.code === 'transport_actif');
  const port = a.kc.etat().port;
  await a.kc.arreter();
  assert.equal(a.eng.etat().transport, null); assert.equal(a.kc.etat().actif, false);
  await assert.rejects(() => new Promise((res, rej) => { const s = net.connect(port, '127.0.0.1', () => res(s)); s.on('error', rej); }));
  await assert.rejects(() => a.kc.rechercher(), (e) => e.code === 'non_demarre');
  await a.rt.creerSimulation('Mobile de test');
  await assert.rejects(() => a.kc.demarrer({ port: 0, udpPort: 0 }), (e) => e.code === 'transport_actif');
});

test('commandes KConnect', async () => {
  const rt = new KPartageRuntime({ workspace: tmp() });
  rt.kconnectOptions = { cibles: [] };
  const run = (id, ...args) => executeKConnectCommand(rt, id, args).then((r) => r.value);
  assert.equal(await run('connect-version'), '1.0.0');
  assert.equal((await run('connect-etat')).actif, false);
  await assert.rejects(() => run('connect-visibilite', 'vrai'), (e) => e.code === 'non_demarre');
  const st = await run('connect-demarrer', '{"port":0,"udp":0}');
  assert.equal(st.actif, true); assert.equal(st.visible, false); assert.equal(st.reseauLocalSeulement, true);
  assert.equal((await run('connect-visibilite', 'vrai')).visible, true);
  assert.equal((await run('connect-appairage-ouvrir', 30)).appairageOuvert, true);
  assert.equal((await run('connect-appairage-fermer')).appairageOuvert, false);
  assert.ok(Array.isArray(await run('connect-liaisons')));
  assert.equal((await run('connect-liaison-instructions', 'bluetooth')).statut, 'hote-requis');
  assert.deepEqual(await run('connect-voisins'), []);
  await assert.rejects(() => run('connect-point-ajouter', '127.0.0.1', '99999'), (e) => e.code === 'argument_invalide');
  await assert.rejects(() => run('connect-appairer', 'kp_aaaaaaaaaaaaaaaaaaaa'), (e) => e.code === 'voisin_inconnu');
  await assert.rejects(() => run('connect-ping', 'kp_aaaaaaaaaaaaaaaaaaaa'), (e) => e.code === 'point_inconnu');
  await assert.rejects(() => run('connect-rechercher', '5'), (e) => e.code === 'argument_invalide');
  await assert.rejects(() => executeKConnectCommand(rt, 'connect-inconnu', []), (e) => e.code === 'command_unavailable');
  assert.equal((await run('connect-arreter')).actif, false);
  await arreterKConnect(rt);
});
