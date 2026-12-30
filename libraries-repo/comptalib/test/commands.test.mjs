import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS, COMMAND_IDS, PERMISSIONS, ComptaLib, buildManifest, executeComptaCommand } from '../src/index.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const run = (e, id, ...args) => executeComptaCommand(e, id, args).then((r) => r.value);
const nouveau = () => new ComptaLib({ exercice: { debut: '2026-01-01', fin: '2026-12-31' } });

test('catalogue : identifiants uniques préfixés compta-, libellés fr/en, permission connue', () => {
  assert.ok(COMMANDS.length >= 35);
  assert.equal(new Set(COMMAND_IDS).size, COMMAND_IDS.length);
  for (const c of COMMANDS) {
    assert.match(c.id, /^compta-[a-z0-9-]+$/);
    for (const l of ['fr', 'en']) assert.ok(c.labels[l]?.length > 10, `${c.id} ${l}`);
    assert.ok(PERMISSIONS.includes(c.permission), c.id);
    // un paramètre facultatif ne précède jamais un paramètre obligatoire
    const i = c.parameters.findIndex((p) => p.endsWith('?'));
    if (i >= 0) assert.ok(c.parameters.slice(i).every((p) => p.endsWith('?')), c.id);
  }
});

test('le manifeste est à jour', () => {
  assert.deepEqual(JSON.parse(readFileSync(path.join(here, '..', 'comptalib.manifest.json'), 'utf8')), buildManifest());
});

test('les commandes en lecture ne modifient jamais le livre', async () => {
  const e = nouveau();
  await run(e, 'compta-ecriture-saisir', { journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: [{ compte: '571', debit: '10' }, { compte: '101', credit: '10' }] });
  const avant = JSON.stringify(e.exporter());
  const exemples = {
    'compta-ecriture-lire': ['E000001'], 'compta-ecritures-lister': [], 'compta-grand-livre': [], 'compta-balance': [], 'compta-journal-lire': ['OD'],
    'compta-solde': ['571'], 'compta-resultat': [], 'compta-bilan': [], 'compta-verifier': [], 'compta-exporter': [], 'compta-export-csv': ['balance'],
    'compta-tva-calculer': ['100', '16'], 'compta-comptes-lister': [], 'compta-journaux-lister': [], 'compta-exercices-lister': [], 'compta-etat': [],
    'compta-facture-generer': [{ sens: 'vente', date: '2026-02-01', ht: '5' }], 'compta-reglement-generer': [{ sens: 'encaissement', date: '2026-02-01', montant: '5' }],
    'compta-paie-generer': [{ date: '2026-02-01', brut: '10', net: '10' }], 'compta-dotation-generer': [{ date: '2026-02-01', montant: '5', compteAmortissement: '2844' }],
    'compta-amortissement-plan': [{ valeur: '100', dureeAnnees: 2, miseEnService: '2026-01-01' }],
  };
  const lecture = COMMANDS.filter((c) => c.permission === 'compta.read' && c.id !== 'compta-version' && c.id !== 'compta-compte-lire');
  for (const c of lecture) { assert.ok(c.id in exemples, `exemple manquant pour ${c.id}`); await run(e, c.id, ...exemples[c.id]); }
  assert.equal(JSON.stringify(e.exporter()), avant);
});

test('scénario complet par commandes : facture → saisie → règlement → lettrage → états → clôture', async () => {
  const e = new ComptaLib();
  await run(e, 'compta-initialiser', { devise: { code: 'USD' }, exercice: { debut: '2026-01-01', fin: '2026-12-31' } });
  const fact = await run(e, 'compta-facture-generer', JSON.stringify({ sens: 'vente', date: '2026-03-01', ht: '1000', tauxTva: 16, piece: 'F1', tiers: 'ACME' }));
  const e1 = await run(e, 'compta-ecriture-saisir', fact);
  const reg = await run(e, 'compta-reglement-generer', { sens: 'encaissement', date: '2026-03-15', montant: '1160', piece: 'R1' });
  const e2 = await run(e, 'compta-ecriture-saisir', reg);
  const l = await run(e, 'compta-lettrer', '411', [`${e1.id}:1`, `${e2.id}:2`]);
  assert.equal(l.code, 'A');
  assert.equal((await run(e, 'compta-balance')).equilibre, true);
  assert.equal((await run(e, 'compta-resultat')).resultatNet, '1000.00');
  assert.equal((await run(e, 'compta-solde', '521')).solde, '1160.00');
  const cl = await run(e, 'compta-exercice-cloturer', '2026');
  assert.equal(cl.nature, 'benefice');
  assert.equal((await run(e, 'compta-verifier')).ok, true);
  const copie = await run(e, 'compta-exporter');
  const f = new ComptaLib();
  await run(f, 'compta-importer', JSON.stringify(copie));
  assert.equal((await run(f, 'compta-etat')).ecritures, 4, 'facture, règlement, clôture, à-nouveaux');
});

test('arguments : trop, pas assez, commande inconnue, JSON invalide', async () => {
  const e = nouveau();
  await assert.rejects(run(e, 'compta-inconnue'), { code: 'command_unavailable', status: 501 });
  await assert.rejects(run(e, 'compta-solde'), { code: 'argument_manquant' });
  await assert.rejects(run(e, 'compta-solde', '571', '2026-01-01', 'extra'), { code: 'invalid_arguments' });
  await assert.rejects(run(e, 'compta-ecriture-saisir', '{pas json'), { code: 'argument_invalide' });
  await assert.rejects(run(e, 'compta-ecriture-saisir', ''), { code: 'argument_invalide' });
  await assert.rejects(run(e, 'compta-compte-ajouter', '', 'x'), { code: 'argument_invalide' });
});
