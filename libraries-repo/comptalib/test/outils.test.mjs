import test from 'node:test';
import assert from 'node:assert/strict';
import { ComptaLib, ComptaError, calculerTva, planAmortissement, ecritureFacture, ecritureReglement, ecriturePaie, ecritureDotation } from '../src/index.mjs';

const code = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof ComptaError, String(e)); return e.code; } assert.fail('aucune erreur levée'); };
const livre = () => new ComptaLib({ exercice: { debut: '2026-01-01', fin: '2026-12-31' } });

test('TVA : depuis HT et depuis TTC, arrondi, taux invalide', () => {
  assert.deepEqual(calculerTva({ montant: '1000', taux: 16 }), { ht: '1000.00', tva: '160.00', ttc: '1160.00', taux: '16' });
  assert.deepEqual(calculerTva({ montant: '1160', taux: '16', base: 'ttc' }), { ht: '1000.00', tva: '160.00', ttc: '1160.00', taux: '16' });
  assert.equal(calculerTva({ montant: '10.03', taux: '18' }).tva, '1.81');           // 1.8054 → 1.81
  const t = calculerTva({ montant: '99.99', taux: '16.5', base: 'ttc' });
  assert.equal(t.ttc, '99.99'); assert.equal(Number(t.ht) + Number(t.tva), 99.99);      // HT + TVA = TTC exactement
  assert.equal(code(() => calculerTva({ montant: '1', taux: '101' })), 'taux_invalide');
  assert.equal(code(() => calculerTva({ montant: '1', taux: '1', base: 'x' })), 'argument_invalide');
});

test('facture de vente, d’achat et avoir : écritures équilibrées et acceptées par le moteur', () => {
  const c = livre();
  const v = c.saisir(ecritureFacture({ sens: 'vente', date: '2026-02-01', ht: '1000', tauxTva: 16, tiers: 'ACME', piece: 'F1' }));
  assert.deepEqual(v.lignes.map((l) => [l.compte, l.debit, l.credit]), [['411', '1160.00', '0.00'], ['701', '0.00', '1000.00'], ['4431', '0.00', '160.00']]);
  assert.equal(v.lignes[0].tiers, 'ACME');
  const a = c.saisir(ecritureFacture({ sens: 'achat', date: '2026-02-02', ht: '500', tauxTva: 16 }));
  assert.deepEqual(a.lignes.map((l) => l.compte), ['401', '601', '4452']);
  assert.equal(a.lignes[0].credit, '580.00');
  c.saisir(ecritureFacture({ sens: 'vente', date: '2026-02-03', ht: '1000', tauxTva: 16, avoir: true }));
  assert.equal(c.solde('411').sens, 'nul', 'l’avoir annule la facture');
  const sansTva = ecritureFacture({ sens: 'vente', date: '2026-02-01', ht: '10' });
  assert.equal(sansTva.lignes.length, 2);
  assert.equal(code(() => ecritureFacture({ sens: 'vente', date: '2026-02-01', ht: '0' })), 'montant_invalide');
  assert.equal(code(() => ecritureFacture({ sens: 'x', date: '2026-02-01', ht: '1' })), 'argument_invalide');
});

test('règlement : banque par défaut, caisse → journal CAI', () => {
  const c = livre();
  const r = ecritureReglement({ sens: 'encaissement', date: '2026-02-01', montant: '50' });
  assert.equal(r.journal, 'BQ');
  assert.equal(ecritureReglement({ sens: 'decaissement', date: '2026-02-01', montant: '5', compteTresorerie: '571' }).journal, 'CAI');
  c.saisir(r);
  assert.equal(c.solde('521').sens, 'debit');
  assert.equal(code(() => ecritureReglement({ sens: 'encaissement', date: '2026-02-01', montant: '0' })), 'montant_invalide');
});

const BULLETIN = { brut: '1000.00', cotisation_salariale: '50.00', impot: '100.00', retenues: '50.00', net: '800.00', cotisation_patronale: '130.00', inpp: '20.00' };

test('paie : écriture équilibrée depuis un bulletin (snake_case) ou agrégée sur plusieurs', () => {
  const c = livre();
  const e = c.saisir(ecriturePaie({ date: '2026-03-31', periode: '2026-03', ...BULLETIN }));
  const m = Object.fromEntries(e.lignes.map((l) => [l.libelle, [l.compte, l.debit, l.credit]]));
  assert.deepEqual(m['Rémunérations brutes'], ['661', '1000.00', '0.00']);
  assert.deepEqual(m['Charges patronales'], ['664', '150.00', '0.00']);
  assert.deepEqual(m['Cotisations sociales (salariales + patronales)'], ['431', '0.00', '180.00']);
  assert.deepEqual(m['Net à payer au personnel'], ['422', '0.00', '800.00']);
  assert.equal(e.totalDebit, '1150.00');
  const lot = ecriturePaie({ date: '2026-03-31', bulletins: [BULLETIN, { ...BULLETIN, brut: '500', cotisationSalariale: '25', impot: '25', retenues: '0', net: '450', cotisationPatronale: '65', inpp: '10' }] });
  assert.equal(lot.lignes.find((l) => l.compte === '422').credit, '1250.00');
  c.saisir(lot);
  assert.equal(c.solde('422').solde, '2050.00', '800 du premier bulletin + 1250 du lot');
});

test('paie : incohérences refusées', () => {
  assert.equal(code(() => ecriturePaie({ date: '2026-03-31', ...BULLETIN, net: '799.99' })), 'paie_desequilibree');
  assert.equal(code(() => ecriturePaie({ date: '2026-03-31', brut: '10' })), 'paie_incomplete');
  assert.equal(code(() => ecriturePaie({ date: '2026-03-31', ...BULLETIN, impot: '-100', net: '1000' })), 'montant_invalide');
  assert.equal(code(() => ecriturePaie({ date: '2026-03-31', bulletins: [] })), 'argument_invalide');
  const sep = ecriturePaie({ date: '2026-03-31', ...BULLETIN, compteInpp: '4381' });
  assert.equal(sep.lignes.find((l) => l.libelle === 'INPP').compte, '4381');
});

test('dotation : 681 / compte d’amortissement', () => {
  const e = ecritureDotation({ date: '2026-12-31', montant: '2000', compteAmortissement: '2844' });
  assert.deepEqual(e.lignes.map((l) => [l.compte, l.debit ?? l.credit]), [['681', '2000.00'], ['2844', '2000.00']]);
  assert.equal(code(() => ecritureDotation({ date: '2026-12-31', montant: '5' })), 'compte_invalide');
});

test('amortissement linéaire : prorata temporis, somme exacte, valeur résiduelle', () => {
  const p = planAmortissement({ valeur: '10000', dureeAnnees: 5, miseEnService: '2026-07-01' });
  assert.deepEqual(p.annuites.map((a) => a.dotation), ['1000.00', '2000.00', '2000.00', '2000.00', '2000.00', '1000.00']);
  assert.equal(p.annuites.at(-1).vnc, '0.00');
  assert.equal(p.annuites.reduce((s, a) => s + a.jours, 0), 1800);
  const r = planAmortissement({ valeur: '10000', valeurResiduelle: '1000', dureeAnnees: 3, miseEnService: '2026-01-01' });
  assert.equal(r.base, '9000.00'); assert.equal(r.annuites.at(-1).vnc, '1000.00'); assert.equal(r.totalAmorti, '9000.00');
});

test('amortissement : la somme des dotations égale toujours la base (arrondis)', () => {
  for (const [valeur, duree, date, methode] of [['100.01', 7, '2026-03-17', 'lineaire'], ['1', 3, '2026-12-31', 'lineaire'], ['12345.67', 9, '2028-02-29', 'degressif'], ['0.05', 2, '2026-05-05', 'degressif']]) {
    const p = planAmortissement({ valeur, dureeAnnees: duree, miseEnService: date, methode, coefficient: '2.25' });
    const somme = p.annuites.reduce((s, a) => s + Math.round(Number(a.dotation) * 100), 0);
    assert.equal(somme, Math.round(Number(valeur) * 100), `${valeur}/${duree}/${methode}`);
    assert.equal(p.annuites.at(-1).vnc, '0.00');
    assert.ok(p.annuites.every((a) => Number(a.dotation) >= 0));
  }
});

test('amortissement dégressif : bascule au linéaire, coefficient obligatoire', () => {
  const p = planAmortissement({ valeur: '10000', dureeAnnees: 5, miseEnService: '2026-01-01', methode: 'degressif', coefficient: '2' });
  assert.deepEqual(p.annuites.map((a) => a.dotation), ['4000.00', '2400.00', '1440.00', '1080.00', '1080.00']);
  assert.equal(code(() => planAmortissement({ valeur: '10', dureeAnnees: 5, miseEnService: '2026-01-01', methode: 'degressif' })), 'argument_invalide');
  assert.equal(code(() => planAmortissement({ valeur: '10', dureeAnnees: 5, miseEnService: '2026-01-01', methode: 'degressif', coefficient: '9' })), 'argument_invalide');
  assert.equal(code(() => planAmortissement({ valeur: '10', valeurResiduelle: '10', dureeAnnees: 5, miseEnService: '2026-01-01' })), 'montant_invalide');
  assert.equal(code(() => planAmortissement({ valeur: '10', dureeAnnees: 0, miseEnService: '2026-01-01' })), 'argument_invalide');
});
