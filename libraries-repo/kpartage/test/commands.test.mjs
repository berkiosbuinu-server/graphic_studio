import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS, COMMAND_IDS, PERMISSIONS, KPartageRuntime, buildManifest, executeKPartageCommand } from '../src/index.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(here, '..', 'kpartage.manifest.json');
const registryPath = path.join(here, '..', '..', '..', 'compiler', 'src', 'system-command-registry.json');
const tmp = () => mkdtempSync(path.join(tmpdir(), 'kpartage-cmd-'));
const dirs = [];
test.after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const run = (rt, id, ...args) => executeKPartageCommand(rt, id, args).then((r) => r.value);

test('catalogue : identifiants uniques, 4 langues, permission connue, préfixe partage-', () => {
  assert.ok(COMMANDS.length >= 30);
  assert.equal(new Set(COMMAND_IDS).size, COMMAND_IDS.length);
  for (const c of COMMANDS) {
    assert.match(c.id, /^partage-[a-z0-9-]+$/);
    for (const l of ['fr', 'en', 'es', 'sw']) assert.ok(c.labels[l]?.length > 5, `${c.id} ${l}`);
    assert.ok(PERMISSIONS.includes(c.permission), c.id);
  }
});

test('le manifeste est à jour et cohérent avec le registre du compilateur', () => {
  assert.deepEqual(JSON.parse(readFileSync(manifestPath, 'utf8')), buildManifest());
  if (!existsSync(registryPath)) return;
  const reg = JSON.parse(readFileSync(registryPath, 'utf8')).commands;
  for (const c of COMMANDS) {
    const r = reg.find((x) => x.id === c.id);
    assert.ok(r, `${c.id} absent du registre : node scripts/sync-system-command-registry.mjs`);
    assert.deepEqual(r.parameters.map((p) => p.name), c.parameters, c.id);
    assert.equal(r.returns, c.returns); assert.equal(r.permission, c.permission); assert.equal(r.domain, 'partage');
  }
  assert.deepEqual(reg.filter((x) => x.id.startsWith('partage-')).map((x) => x.id).sort(), [...COMMAND_IDS].sort());
});

test('parcours complet par commandes : appareil de test, envoi, acceptation, réception', async () => {
  const ws = tmp(), st = tmp(); dirs.push(ws, st);
  const rt = new KPartageRuntime({ workspace: ws, stateDir: st, nom: 'Poste dev' });
  assert.equal(await run(rt, 'partage-version'), '1.0.0');
  assert.equal((await run(rt, 'partage-identite')).nom, 'Poste dev');

  const sim = await run(rt, 'partage-simulation-creer', 'Téléphone de test', '{"reponse":"accepter"}');
  assert.equal(sim.confiance, 'verifie'); assert.equal(sim.favori, true);
  assert.equal((await run(rt, 'partage-appareils-lister', 'favoris')).length, 1);

  // Envoyer (arguments sous forme de texte JSON, comme les scripts BERKIOS)
  writeFileSync(path.join(ws, 'photo.txt'), 'pixels');
  const f = await run(rt, 'partage-element-fichier', 'photo.txt');
  const t = await run(rt, 'partage-element-texte', 'Bonjour');
  const offre = await run(rt, 'partage-offre-creer', JSON.stringify([f, t.id]), JSON.stringify({ message: 'Voici', vers: sim.id }));
  const sent = await run(rt, 'partage-offre-envoyer', offre.id);
  assert.equal(sent.livree, true);
  assert.equal((await rt.engine.attendreStatut(offre.id, 'terminee')).statut, 'terminee');
  assert.equal((await run(rt, 'partage-offres-lister', 'terminee')).length, 1);
  assert.equal((await run(rt, 'partage-offre-lire', offre.id)).message, 'Voici');
  assert.equal(await run(rt, 'partage-offre-lire', 'of_inexistant1'), null);

  // Recevoir
  assert.equal((await run(rt, 'partage-reception-mode')), 'inactif');
  await run(rt, 'partage-reception-activer', 'favoris');
  await run(rt, 'partage-simulation-envoyer', sim.id, '["Coucou depuis le téléphone", {"type":"presse-papiers","contenu":"copié"}]');
  const [recu] = await run(rt, 'partage-recu-lister', 'en-attente');
  assert.equal(recu.confiance, 'verifie');
  assert.deepEqual((await run(rt, 'partage-recu-textes', recu.id)).map((x) => x.contenu), ['Coucou depuis le téléphone', 'copié']);
  const acc = await run(rt, 'partage-recu-accepter', recu.id);
  assert.equal(acc.statut, 'terminee');
  await run(rt, 'partage-reception-desactiver');
  assert.equal(await run(rt, 'partage-reception-mode'), 'inactif');

  const hist = await run(rt, 'partage-historique-lister', '5');
  assert.equal(hist.length, 5);
  assert.ok((await run(rt, 'partage-historique-lister', 100, 'offre-recue')).length >= 1);
  assert.ok((await run(rt, 'partage-historique-effacer')) > 5);
  assert.equal((await run(rt, 'partage-etat')).appareils.favoris, 1);
  assert.equal((await run(rt, 'partage-purger')).expirees, 0);
});

test('commandes : arguments invalides, inconnus, trop nombreux', async () => {
  const ws = tmp(); dirs.push(ws);
  const rt = new KPartageRuntime({ workspace: ws });
  await assert.rejects(() => run(rt, 'partage-element-fichier'), (e) => e.code === 'argument_manquant');
  await assert.rejects(() => run(rt, 'partage-element-fichier', 42), (e) => e.code === 'argument_invalide');
  await assert.rejects(() => run(rt, 'partage-element-fichier', 'a\0b'), (e) => e.code === 'argument_invalide');
  await assert.rejects(() => run(rt, 'partage-offre-creer', '{pas du json'), (e) => e.code === 'json_invalide');
  await assert.rejects(() => run(rt, 'partage-appareil-enregistrer', '{"id":"kp_x"}'), (e) => e.code === 'carte_invalide');
  await assert.rejects(() => run(rt, 'partage-reception-activer', 'inactif'), (e) => e.code === 'mode_invalide');
  await assert.rejects(() => run(rt, 'partage-historique-lister', '0'), (e) => e.code === 'argument_invalide');
  await assert.rejects(() => run(rt, 'partage-simulation-creer', 'x', '{"reponse":"nimporte"}'), (e) => e.code === 'option_invalide');
  await assert.rejects(() => executeKPartageCommand(rt, 'partage-inconnu', []), (e) => e.code === 'command_unavailable');
  await assert.rejects(() => executeKPartageCommand(rt, 'partage-version', new Array(9).fill('x')), (e) => e.code === 'invalid_arguments');
  await assert.rejects(() => run(rt, 'partage-simulation-envoyer', 'kp_aaaaaaaaaaaaaaaaaaaa', '["x"]'), (e) => e.code === 'simulation_inconnue');
});

test('appairage par commandes : carte → code → confirmation', async () => {
  const [w1, w2] = [tmp(), tmp()]; dirs.push(w1, w2);
  const a = new KPartageRuntime({ workspace: w1, nom: 'A' }), b = new KPartageRuntime({ workspace: w2, nom: 'B' });
  const cardA = await run(a, 'partage-identite'), cardB = await run(b, 'partage-identite');
  const onA = await run(a, 'partage-appareil-enregistrer', JSON.stringify(cardB));
  const onB = await run(b, 'partage-appareil-enregistrer', cardA);
  assert.equal(onA.codeAppairage, onB.codeAppairage);
  assert.equal((await run(a, 'partage-appareil-confirmer', cardB.id, '000000')).verifie, false);
  assert.equal((await run(a, 'partage-appareil-confirmer', cardB.id, onB.codeAppairage)).verifie, true);
  assert.equal((await run(a, 'partage-favori-ajouter', cardB.id)).favori, true);
  assert.equal((await run(a, 'partage-favoris-lister')).length, 1);
  assert.equal((await run(a, 'partage-favori-retirer', cardB.id)).favori, false);
  assert.equal((await run(a, 'partage-appareil-bloquer', cardB.id)).bloque, true);
  assert.equal((await run(a, 'partage-appareil-bloquer', cardB.id, 'false')).bloque, false);
  assert.equal(await run(a, 'partage-appareil-oublier', cardB.id), true);
  assert.equal((await run(a, 'partage-appareils-lister')).length, 0);
});
