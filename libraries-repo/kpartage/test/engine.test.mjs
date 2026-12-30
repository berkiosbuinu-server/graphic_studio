import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { KPartage, MemoryHub, MemoryStore, JsonFileStore, buildEnvelope, signEnvelope, encodeEnvelope } from '../src/index.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'kpartage-'));
const cleanup = [];
test.after(() => cleanup.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Deux appareils appairés et vérifiés sur un hub mémoire. */
function pair({ favoris = true, now } = {}) {
  const hub = new MemoryHub();
  const dirA = tmp(), dirB = tmp(); cleanup.push(dirA, dirB);
  const a = new KPartage({ workspace: dirA, nom: 'Alice', plateforme: 'windows', now });
  const b = new KPartage({ workspace: dirB, nom: 'Bob', plateforme: 'android', now });
  a.attacherTransport(hub.attach(a)); b.attacherTransport(hub.attach(b));
  const codeA = a.enregistrerAppareil(b.carte()).codeAppairage;
  const codeB = b.enregistrerAppareil(a.carte()).codeAppairage;
  assert.equal(codeA, codeB, 'les deux écrans affichent le même code');
  assert.equal(a.confirmerAppareil(b.id, codeB).verifie, true);
  assert.equal(b.confirmerAppareil(a.id, codeA).verifie, true);
  if (favoris) { a.favoriAjouter(b.id); b.favoriAjouter(a.id); }
  return { hub, a, b, dirA, dirB };
}

test('appairage : même code des deux côtés, mauvais code refusé puis verrouillage', () => {
  const { a } = pair({ favoris: false });
  const c = new KPartage({ workspace: tmp() }); cleanup.push(c.workspace);
  const view = a.enregistrerAppareil(c.carte());
  assert.match(view.codeAppairage, /^\d{3} \d{3}$/);
  assert.equal(view.confiance, 'non-verifie');
  assert.equal(a.confirmerAppareil(c.id, '000 000').verifie, false);
  for (let i = 0; i < 4; i++) a.confirmerAppareil(c.id, '000 000');
  assert.throws(() => a.confirmerAppareil(c.id, view.codeAppairage), (e) => e.code === 'appairage_verrouille');
  assert.throws(() => a.favoriAjouter(c.id), (e) => e.code === 'appareil_non_verifie');
});

test('carte falsifiée : identifiant ne correspondant pas à la clé publique refusé', () => {
  const a = new KPartage({ workspace: tmp() }); const b = new KPartage({ workspace: tmp() }); cleanup.push(a.workspace, b.workspace);
  assert.throws(() => a.enregistrerAppareil({ ...b.carte(), id: 'kp_aaaaaaaaaaaaaaaaaaaa' }), (e) => e.code === 'carte_invalide');
  assert.throws(() => a.enregistrerAppareil({ ...b.carte(), cle: 'AAAA' }), (e) => e.code === 'carte_invalide');
  assert.throws(() => a.enregistrerAppareil(a.carte()), (e) => e.code === 'appareil_local');
});

test('texte : offre → acceptation → terminée des deux côtés', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  const el = await a.elementTexte('Bonjour Bob 👋');
  const offre = a.creerOffre({ items: [el], message: 'Salut', vers: b.id });
  const res = await a.envoyerOffre(offre.id);
  assert.equal(res.livree, true);
  const [recu] = b.recus({ statut: 'en-attente' });
  assert.equal(recu.confiance, 'verifie');
  assert.equal(recu.message, 'Salut');
  assert.deepEqual(b.lireTextes(recu.id).map((t) => t.contenu), ['Bonjour Bob 👋']);
  await b.accepter(recu.id);
  assert.equal((await a.attendreStatut(offre.id, 'terminee')).statut, 'terminee');
  assert.equal(b.lireRecu(recu.id).statut, 'terminee');
});

test('refus : l\'expéditeur voit « refusee » avec la raison', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  const offre = a.creerOffre({ items: [await a.elementPressePapiers('secret')], vers: b.id });
  await a.envoyerOffre(offre.id);
  await b.refuser(b.recus()[0].id, 'Pas maintenant');
  const o = await a.attendreStatut(offre.id, 'refusee');
  assert.equal(o.raison, 'Pas maintenant');
});

test('modes de réception : inactif, favoris, tous', async () => {
  const { a, b } = pair({ favoris: false });
  const send = async () => a.envoyerOffre(a.creerOffre({ items: [await a.elementTexte('x')], vers: b.id }).id);
  let r = await send();
  assert.equal(r.statut, 'en-file'); assert.equal(r.livraison.code, 'reception_inactive');
  b.activerReception('favoris');
  r = await send(); assert.equal(r.livraison.code, 'expediteur_non_favori');
  b.favoriAjouter(a.id);
  r = await send(); assert.equal(r.livree, true);
  b.desactiverReception();
  r = await send(); assert.equal(r.livraison.code, 'reception_inactive');
  assert.equal(b.recus().length, 1);
});

test('appareil bloqué : rien n\'est reçu ; débloquage possible', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  b.bloquerAppareil(a.id, true);
  const r = await a.envoyerOffre(a.creerOffre({ items: [await a.elementTexte('x')], vers: b.id }).id);
  assert.equal(r.livraison.code, 'expediteur_bloque');
  assert.equal(b.appareils({ filtre: 'favoris' }).length, 0);
  b.bloquerAppareil(a.id, false);
  assert.equal((await a.envoyerOffre(r.id)).livree, true);
});

test('expéditeur inconnu (non appairé) : offre acceptée en mode « tous », marquée inconnu', async () => {
  const hub = new MemoryHub();
  const a = new KPartage({ workspace: tmp() }); const b = new KPartage({ workspace: tmp() }); cleanup.push(a.workspace, b.workspace);
  a.attacherTransport(hub.attach(a)); b.attacherTransport(hub.attach(b));
  a.enregistrerAppareil(b.carte()); // A connaît B (non vérifié) ; B ne connaît pas A
  b.activerReception('tous');
  await a.envoyerOffre(a.creerOffre({ items: [await a.elementTexte('salut')], vers: b.id }).id);
  const [o] = b.recus();
  assert.equal(o.confiance, 'inconnu');
  assert.match(o.de.empreinte, /^([0-9a-f]{4} ){7}[0-9a-f]{4}$/);
  b.activerReception('favoris');
  const r = await a.envoyerOffre(a.creerOffre({ items: [await a.elementTexte('2')], vers: b.id }).id);
  assert.equal(r.livraison.code, 'expediteur_non_favori');
});

test('signature : enveloppe sans MAC ou avec MAC faux rejetée pour un pair vérifié', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  const env = buildEnvelope({ type: 'offre', from: a.carte(), to: b.id, now: Date.now(), payload: { offre: { id: 'of_abcdefgh', elements: [{ id: 'it_abcdefg', type: 'texte', contenu: 'piégé' }] } } });
  assert.equal((await b.recevoir(encodeEnvelope(env))).code, 'signature_invalide');
  const bad = signEnvelope(env, Buffer.alloc(32, 1).toString('base64url'));
  assert.equal((await b.recevoir(encodeEnvelope(bad))).code, 'signature_invalide');
  assert.equal(b.recus().length, 0);
});

test('enveloppes malformées et rejouées', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  for (const junk of ['', 'pas du json', '[]', '{"v":2}', '{"v":1,"type":"x"}', 'x'.repeat(2e6)]) assert.equal((await b.recevoir(junk)).ok, false);
  const wire = [];
  const t = { nom: 't', send: async (to, enc) => { wire.push(enc); return { ok: true }; } };
  a.attacherTransport(t);
  await a.envoyerOffre(a.creerOffre({ items: [await a.elementTexte('une fois')], vers: b.id }).id);
  assert.equal((await b.recevoir(wire[0])).ok, true);
  assert.equal((await b.recevoir(wire[0])).doublon, true);
  assert.equal(b.recus().length, 1);
});

test('fichier : transfert simulé, SHA-256 vérifié, jamais d\'écrasement', async () => {
  const { a, b, dirA } = pair();
  b.activerReception('tous');
  writeFileSync(path.join(dirA, 'rapport.txt'), 'contenu du rapport');
  const el = await a.elementFichier('rapport.txt');
  assert.equal(el.sha256.length, 64); assert.equal(el.taille, 18); assert.equal(el.mime, 'text/plain');
  assert.equal(JSON.stringify(el).includes(dirA), false, 'aucun chemin local dans le descripteur');
  const o1 = a.creerOffre({ items: [el], vers: b.id });
  await a.envoyerOffre(o1.id);
  const acc = await b.accepter(b.recus()[0].id);
  assert.equal(acc.statut, 'terminee');
  assert.equal(readFileSync(path.join(b.workspace, acc.elements[0].cible), 'utf8'), 'contenu du rapport');
  assert.equal((await a.attendreStatut(o1.id, 'terminee')).statut, 'terminee');
  // Deuxième envoi du même nom → « rapport (1).txt »
  const o2 = a.creerOffre({ items: [await a.elementFichier('rapport.txt')], vers: b.id });
  await a.envoyerOffre(o2.id);
  const acc2 = await b.accepter(b.recus({ statut: 'en-attente' })[0].id);
  assert.match(acc2.elements[0].cible, /rapport \(1\)\.txt$/);
});

test('dossier : arborescence copiée et vérifiée', async () => {
  const { a, b, dirA } = pair();
  b.activerReception('tous');
  mkdirSync(path.join(dirA, 'projet', 'sous'), { recursive: true });
  writeFileSync(path.join(dirA, 'projet', 'a.txt'), 'A'); writeFileSync(path.join(dirA, 'projet', 'sous', 'b.txt'), 'BB');
  const el = await a.elementDossier('projet');
  assert.equal(el.nombre, 2); assert.equal(el.taille, 3);
  await a.envoyerOffre(a.creerOffre({ items: [el], vers: b.id }).id);
  const acc = await b.accepter(b.recus()[0].id);
  assert.equal(acc.statut, 'terminee');
  assert.equal(readFileSync(path.join(b.workspace, acc.elements[0].cible, 'sous', 'b.txt'), 'utf8'), 'BB');
});

test('application : plateforme déduite de l\'extension', async () => {
  const { a, dirA } = pair();
  writeFileSync(path.join(dirA, 'jeu.apk'), 'apk');
  const el = await a.elementApplication('jeu.apk', { version: '1.2.0' });
  assert.equal(el.plateforme, 'android'); assert.equal(el.version, '1.2.0'); assert.equal(el.fichier.mime, 'application/vnd.android.package-archive');
});

test('élément modifié après préparation : envoi refusé', async () => {
  const { a, b, dirA } = pair();
  b.activerReception('tous');
  writeFileSync(path.join(dirA, 'f.txt'), 'v1');
  const o = a.creerOffre({ items: [await a.elementFichier('f.txt')], vers: b.id });
  await new Promise((r) => setTimeout(r, 15));
  writeFileSync(path.join(dirA, 'f.txt'), 'v2-modifié');
  await assert.rejects(() => a.envoyerOffre(o.id), (e) => e.code === 'element_modifie');
});

test('sécurité chemins : traversée, lien symbolique, chemin absolu', async () => {
  const { a, dirA } = pair();
  const outside = tmp(); cleanup.push(outside);
  writeFileSync(path.join(outside, 'secret.txt'), 'x');
  await assert.rejects(() => a.elementFichier('../secret.txt'), (e) => e.code === 'chemin_hors_workspace');
  await assert.rejects(() => a.elementFichier(path.join(outside, 'secret.txt')), (e) => e.code === 'chemin_hors_workspace');
  symlinkSync(path.join(outside, 'secret.txt'), path.join(dirA, 'lien.txt'));
  await assert.rejects(() => a.elementFichier('lien.txt'), (e) => e.code === 'chemin_hors_workspace');
  symlinkSync(outside, path.join(dirA, 'dos'));
  await assert.rejects(() => a.elementDossier('dos'), (e) => e.code === 'chemin_hors_workspace');
  await assert.rejects(() => a.elementTexte(''), (e) => e.code === 'argument_invalide' || e.code === 'texte_vide');
});

test('offre hostile signée par un pair non vérifié : contenu assaini', async () => {
  const a = new KPartage({ workspace: tmp() }); const b = new KPartage({ workspace: tmp() }); cleanup.push(a.workspace, b.workspace);
  b.activerReception('tous');
  const evil = { id: 'it_evil123', type: 'dossier', nom: '../../etc', fichiers: [{ chemin: '../../../escape.txt', taille: 1, sha256: 'a'.repeat(64) }, { chemin: 'CON.txt', taille: 1, sha256: 'b'.repeat(64) }, { chemin: '/abs/x:y.txt', taille: 1, sha256: 'c'.repeat(64) }] };
  const mk = (item, id = 'of_hostile01') => encodeEnvelope(buildEnvelope({ type: 'offre', from: a.carte(), to: b.id, now: Date.now(), payload: { offre: { id, message: 'a\u0000b‮', elements: [item] } } }));
  assert.equal((await b.recevoir(mk(evil))).ok, true);
  const o = b.recus()[0];
  assert.equal(o.message, 'a b');
  for (const f of o.elements[0].fichiers) { assert.equal(f.chemin.includes('..'), false); assert.equal(f.chemin.startsWith('/'), false); assert.equal(/[:<>|?*]/.test(f.chemin), false); assert.equal(/^con(\.|$)/i.test(f.chemin.split('/').pop()), false); }
  assert.equal(o.elements[0].nom.includes('/'), false);
  for (const bad of [
    { id: 'it_x123456', type: 'fichier', nom: 'a', taille: -1, sha256: 'a'.repeat(64) },
    { id: 'it_x123456', type: 'fichier', nom: 'a', taille: 1, sha256: 'zz' },
    { id: 'it_x123456', type: 'fichier', nom: 'a', taille: 1e15, sha256: 'a'.repeat(64) },
    { id: 'it_x123456', type: 'exe', nom: 'a' },
    { id: '../x', type: 'texte', contenu: 'a' },
    { id: 'it_x123456', type: 'dossier', nom: 'd', fichiers: [] },
    { id: 'it_x123456', type: 'texte', contenu: 'x'.repeat(300000) },
  ]) assert.equal((await b.recevoir(mk(bad, `of_${Math.random().toString(36).slice(2, 12)}`))).ok, false, JSON.stringify(bad).slice(0, 60));
});

test('transport externe : marquerElementRecu vérifie SHA-256 et taille', async () => {
  const dirB = tmp(); cleanup.push(dirB);
  const dirA = tmp(); cleanup.push(dirA);
  const a = new KPartage({ workspace: dirA }); const b = new KPartage({ workspace: dirB });
  const wire = [];
  a.attacherTransport({ nom: 't', send: async (_t, enc) => { wire.push(enc); return { ok: true }; } });
  b.attacherTransport({ nom: 'ktransfer-test', send: async () => ({ ok: true }) }); // pas de fetch : transfert géré à part
  b.activerReception('tous');
  writeFileSync(path.join(dirA, 'doc.txt'), 'bonjour');
  a.enregistrerAppareil(b.carte());
  const o = a.creerOffre({ items: [await a.elementFichier('doc.txt')], vers: b.id });
  await a.envoyerOffre(o.id);
  assert.equal((await b.recevoir(wire[0])).ok, true);
  const recu = b.recus()[0];
  const acc = await b.accepter(recu.id);
  assert.equal(acc.statut, 'acceptee');
  const itemId = acc.elements[0].id;
  assert.equal((await b.marquerElementRecu(recu.id, itemId)).code, 'fichier_manquant');
  writeFileSync(path.join(dirB, acc.elements[0].cible), 'bonjouR');
  assert.equal((await b.marquerElementRecu(recu.id, itemId)).code, 'empreinte_differente');
  assert.equal(b.lireRecu(recu.id).statut, 'acceptee');
  writeFileSync(path.join(dirB, acc.elements[0].cible), 'bonjour');
  const ok = await b.marquerElementRecu(recu.id, itemId);
  assert.equal(ok.ok, true); assert.equal(ok.offre, 'terminee');
});

test('annulation par l\'expéditeur : reçue annulée côté destinataire', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  const o = a.creerOffre({ items: [await a.elementTexte('x')], vers: b.id });
  await a.envoyerOffre(o.id);
  await a.annulerOffre(o.id);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(b.recus()[0].statut, 'annulee');
  await assert.rejects(() => b.accepter(b.recus()[0].id), (e) => e.code === 'etat_invalide');
});

test('expiration des offres et purge', async () => {
  let t = 1_000_000;
  const { a, b } = pair({ now: () => t });
  b.activerReception('tous');
  const o = a.creerOffre({ items: [await a.elementTexte('x')], vers: b.id });
  await a.envoyerOffre(o.id);
  t += 25 * 3600 * 1000;
  assert.equal(b.recus()[0].statut, 'expiree');
  await assert.rejects(() => b.accepter(b.recus()[0].id), (e) => e.code === 'offre_expiree');
  assert.equal(a.lireOffre(o.id).statut, 'expiree');
  t += 31 * 24 * 3600 * 1000;
  assert.ok(a.purger().supprimees >= 1);
  assert.equal(a.lireOffre(o.id), null);
});

test('hors ligne : offre mise en file puis renvoyée', async () => {
  const { hub, a, b } = pair();
  b.activerReception('tous');
  hub.coupure(b.id);
  const o = a.creerOffre({ items: [await a.elementTexte('plus tard')], vers: b.id });
  const r = await a.envoyerOffre(o.id);
  assert.equal(r.statut, 'en-file'); assert.equal(r.livraison.code, 'hors_ligne');
  hub.coupure(b.id, false);
  assert.equal((await a.envoyerOffre(o.id)).statut, 'envoyee');
});

test('persistance : identité, appareils et offres survivent au redémarrage ; secrets jamais exposés', async () => {
  const dir = tmp(), state = path.join(tmp(), 'state.json'); cleanup.push(dir, path.dirname(state));
  const x = new KPartage({ workspace: dir, nom: 'Persistant', store: new JsonFileStore(state) });
  const y = new KPartage({ workspace: tmp() }); cleanup.push(y.workspace);
  x.enregistrerAppareil(y.carte());
  const id = x.id;
  const x2 = new KPartage({ workspace: dir, store: new JsonFileStore(state) });
  assert.equal(x2.id, id); assert.equal(x2.identite().nom, 'Persistant'); assert.equal(x2.appareils().length, 1);
  const dump = JSON.stringify([x2.identite(), x2.appareils(), x2.etat(), x2.historique()]);
  const raw = JSON.parse(readFileSync(state, 'utf8'));
  assert.equal(dump.includes(raw.identity.clePrivee), false);
  for (const d of Object.values(raw.devices)) assert.equal(dump.includes(d.linkKey), false);
  assert.equal(JSON.stringify(x2.elementTexte('t') && x2.creerOffre({ items: [Object.keys(JSON.parse(readFileSync(state, 'utf8')).elements)[0]] })).includes('sources'), false);
  if (process.platform !== 'win32') assert.equal((await import('node:fs')).statSync(state).mode & 0o077, 0, 'fichier d\'état en 0600');
});

test('limites : trop d\'éléments, offre vide, élément inconnu, historique borné', async () => {
  const a = new KPartage({ workspace: tmp(), limits: { maxHistory: 5 } }); cleanup.push(a.workspace);
  assert.throws(() => a.creerOffre({ items: [] }), (e) => e.code === 'offre_vide');
  assert.throws(() => a.creerOffre({ items: ['it_inconnu123'] }), (e) => e.code === 'element_inconnu');
  assert.throws(() => a.creerOffre({ items: [{ id: 'x', contenu: 'forgé', source: { chemin: '/etc/passwd' } }] }), (e) => e.code === 'element_invalide');
  for (let i = 0; i < 10; i++) a.definirNom(`n${i}`);
  assert.equal(a.historique({ limite: 100 }).length, 5);
  assert.equal(a.effacerHistorique(), 5);
});

test('événements : offre-recue, offre-acceptee, recu-termine', async () => {
  const { a, b } = pair();
  b.activerReception('tous');
  const seen = [];
  b.on('offre-recue', (o) => seen.push(`recue:${o.elements.length}`)); b.on('recu-termine', () => seen.push('termine')); a.on('offre-terminee', () => seen.push('terminee-a'));
  const o = a.creerOffre({ items: [await a.elementTexte('evt')], vers: b.id });
  await a.envoyerOffre(o.id);
  await b.accepter(b.recus()[0].id);
  await a.attendreStatut(o.id, 'terminee');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(seen, ['recue:1', 'termine', 'terminee-a']);
});

test('arborescence reçue : jamais hors du dossier de réception', async () => {
  const { a, b, dirA } = pair();
  b.activerReception('tous');
  writeFileSync(path.join(dirA, 'ok.txt'), 'ok');
  await a.envoyerOffre(a.creerOffre({ items: [await a.elementFichier('ok.txt')], vers: b.id }).id);
  await assert.rejects(() => b.accepter(b.recus()[0].id, { destination: '../dehors' }), (e) => e.code === 'chemin_hors_workspace');
  const acc = await b.accepter(b.recus()[0].id, { destination: 'mes/recus' });
  assert.ok(existsSync(path.join(b.workspace, 'mes', 'recus', 'ok.txt')));
  assert.equal(acc.destination, 'mes/recus');
  assert.deepEqual(readdirSync(b.workspace).sort(), ['mes']);
});
