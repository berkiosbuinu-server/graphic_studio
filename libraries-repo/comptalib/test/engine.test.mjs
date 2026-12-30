import test from 'node:test';
import assert from 'node:assert/strict';
import { ComptaLib, ComptaError, parseMontant, formaterMontant, mulDiv } from '../src/index.mjs';

const horloge = () => '2026-01-01T00:00:00.000Z';
const livre = (o = {}) => new ComptaLib({ maintenant: horloge, exercice: { debut: '2026-01-01', fin: '2026-12-31' }, ...o });
const code = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof ComptaError, String(e)); return e.code; } assert.fail('aucune erreur levée'); };
const vente = (c, date = '2026-03-01', ttc = '1160') => c.saisir({ journal: 'VTE', date, libelle: 'Vente', lignes: [{ compte: '411', debit: ttc }, { compte: '701', credit: '1000' }, { compte: '4431', credit: String(Number(ttc) - 1000) }] });

test('montants : analyse, arrondi demi supérieur et formatage sans flottant', () => {
  assert.equal(parseMontant('1234,5'), 123450n);
  assert.equal(parseMontant('0.005'), 1n);
  assert.equal(parseMontant('-0.005'), -1n);
  assert.equal(parseMontant(0.1 + 0.2), 30n);
  assert.equal(formaterMontant(-5n), '-0.05');
  assert.equal(formaterMontant(123n, 0), '123');
  assert.equal(mulDiv(-7n, 1n, 2n), -4n);
  assert.equal(code(() => parseMontant('12a')), 'montant_invalide');
  assert.equal(code(() => parseMontant('1'.repeat(16))), 'montant_trop_grand');
});

test('écriture : numérotation continue par journal et exercice', () => {
  const c = livre();
  assert.equal(vente(c).numero, 'VTE-2026-00001');
  assert.equal(vente(c).numero, 'VTE-2026-00002');
  assert.equal(c.saisir({ journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: [{ compte: '571', debit: '5' }, { compte: '101', credit: '5' }] }).numero, 'OD-2026-00001');
});

test('écriture : refus du déséquilibre, des comptes inconnus, des lignes mal formées et des dates hors exercice', () => {
  const c = livre();
  const L = (...l) => ({ journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: l });
  assert.equal(code(() => c.saisir(L({ compte: '571', debit: '10' }, { compte: '101', credit: '9.99' }))), 'ecriture_desequilibree');
  assert.equal(code(() => c.saisir(L({ compte: '999', debit: '1' }, { compte: '101', credit: '1' }))), 'compte_inconnu');
  assert.equal(code(() => c.saisir(L({ compte: '571', debit: '1', credit: '1' }, { compte: '101', credit: '1' }))), 'ligne_invalide');
  assert.equal(code(() => c.saisir(L({ compte: '571', debit: '-1' }, { compte: '101', credit: '1' }))), 'ligne_invalide');
  assert.equal(code(() => c.saisir(L({ compte: '571' }, { compte: '101', credit: '1' }))), 'ligne_invalide');
  assert.equal(code(() => c.saisir(L({ compte: '571', debit: '1' }))), 'ecriture_invalide');
  assert.equal(code(() => c.saisir({ ...L({ compte: '571', debit: '1' }, { compte: '101', credit: '1' }), date: '2027-02-01' })), 'hors_exercice');
  assert.equal(code(() => c.saisir({ ...L({ compte: '571', debit: '1' }, { compte: '101', credit: '1' }), date: '2026-02-30' })), 'date_invalide');
  assert.equal(code(() => c.saisir({ ...L({ compte: '571', debit: '1' }, { compte: '101', credit: '1' }), journal: 'ZZ' })), 'journal_inconnu');
  assert.equal(c.etat().ecritures, 0, 'une écriture refusée ne laisse aucune trace');
  assert.equal(c.saisir(L({ compte: '571', debit: '1' }, { compte: '101', credit: '1' })).id, 'E000001', 'la séquence n’a pas de trou après un refus');
});

test('brouillon : modifiable puis validé ; la validation contrôle l’équilibre', () => {
  const c = livre();
  const b = c.saisir({ brouillon: true, journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: [{ compte: '571', debit: '10' }, { compte: '101', credit: '4' }] });
  assert.equal(b.statut, 'brouillon'); assert.equal(b.numero, null);
  assert.equal(c.balance().lignes.length, 0, 'un brouillon n’apparaît pas dans les états');
  assert.equal(code(() => c.valider(b.id)), 'ecriture_desequilibree');
  assert.equal(c.supprimer(b.id), true);
  assert.equal(code(() => c.lire(b.id)), 'ecriture_inconnue');
});

test('une écriture validée est immuable : suppression refusée, extourne unique', () => {
  const c = livre();
  const e = vente(c);
  assert.equal(code(() => c.supprimer(e.id)), 'ecriture_validee');
  const x = c.extourner(e.id, { libelle: 'Annulation' });
  assert.equal(x.extourneDe, e.id);
  assert.equal(c.lire(e.id).extourneePar, x.id);
  assert.equal(code(() => c.extourner(e.id)), 'deja_extournee');
  assert.equal(code(() => c.extourner(x.id)), 'etat_invalide');
  assert.equal(c.solde('411').sens, 'nul');
});

test('verrouillage : saisie interdite jusqu’à la date, jamais de recul', () => {
  const c = livre();
  vente(c, '2026-01-15');
  c.verrouillerJusquau('2026-01-31');
  assert.equal(code(() => vente(c, '2026-01-31')), 'periode_verrouillee');
  assert.equal(vente(c, '2026-02-01').numero, 'VTE-2026-00002');
  assert.equal(code(() => c.verrouillerJusquau('2026-01-01')), 'verrou_recul');
  const e = c.lister({ au: '2026-01-31' })[0];
  assert.equal(code(() => c.extourner(e.id)), 'periode_verrouillee');
  assert.equal(c.extourner(e.id, { date: '2026-02-05' }).date, '2026-02-05');
});

test('soldes, grand livre et balance : cohérents et équilibrés', () => {
  const c = livre();
  vente(c, '2026-02-01'); vente(c, '2026-03-01');
  c.saisir({ journal: 'BQ', date: '2026-03-05', libelle: 'Règlement', lignes: [{ compte: '521', debit: '1160' }, { compte: '411', credit: '1160', tiers: 'ACME' }] });
  assert.deepEqual(c.solde('411'), { compte: '411', du: '2026-01-01', au: '2026-12-31', debit: '2320.00', credit: '1160.00', solde: '1160.00', sens: 'debit' });
  const gl = c.grandLivre({ compte: '411' }).comptes[0];
  assert.deepEqual(gl.lignes.map((l) => l.solde), ['1160.00', '2320.00', '1160.00']);
  const b = c.balance();
  assert.equal(b.equilibre, true);
  assert.equal(b.totaux.debit, b.totaux.credit);
  assert.equal(b.totaux.soldeDebiteur, b.totaux.soldeCrediteur);
  // période au milieu de l'exercice : le report reprend le début d'exercice
  const m = c.balance({ du: '2026-03-01', au: '2026-12-31' });
  assert.equal(m.equilibre, true);
  assert.equal(m.lignes.find((l) => l.compte === '411').reportDebit, '1160.00');
  assert.equal(c.grandLivre({ compte: '411', du: '2026-03-01' }).comptes[0].ouverture, '1160.00');
});

test('résultat et bilan : charges, produits, HAO, impôt ; bilan équilibré avant clôture', () => {
  const c = livre();
  vente(c);
  c.ajouterCompte('821', 'Produit de cession'); c.ajouterCompte('891', 'Impôt sur le résultat');
  const od = (compte, debit, credit) => c.saisir({ journal: 'OD', date: '2026-06-01', libelle: 'x', lignes: [{ compte: '521', debit, credit }, { compte, debit: credit, credit: debit }] });
  od('605', undefined, '100');          // charge 100
  od('821', '50', undefined);           // produit HAO 50
  od('891', undefined, '30');           // impôt 30
  const r = c.resultat();
  assert.equal(r.totaux.produits, '1000.00'); assert.equal(r.totaux.charges, '100.00');
  assert.equal(r.resultatExploitation, '900.00'); assert.equal(r.resultatHao, '50.00');
  assert.equal(r.resultatAvantImpot, '950.00'); assert.equal(r.resultatNet, '920.00'); assert.equal(r.nature, 'benefice');
  const b = c.bilan();
  assert.equal(b.equilibre, true);
  assert.ok(b.passif.some((l) => l.libelle.includes('bénéfice') && l.montant === '920.00'));
});

test('lettrage : équilibre exigé, ligne lettrée une seule fois, délettrage', () => {
  const c = livre();
  vente(c, '2026-02-01');
  c.saisir({ journal: 'BQ', date: '2026-02-10', libelle: 'Règlement', lignes: [{ compte: '521', debit: '1160' }, { compte: '411', credit: '1160' }] });
  c.saisir({ journal: 'BQ', date: '2026-02-11', libelle: 'Autre', lignes: [{ compte: '521', debit: '5' }, { compte: '411', credit: '5' }] });
  assert.equal(code(() => c.lettrer('411', ['E000001:1', 'E000003:2'])), 'lettrage_desequilibre');
  assert.deepEqual(c.lettrer('411', ['E000001:1', 'E000002:2']), { compte: '411', code: 'A', lignes: 2, montant: '1160.00' });
  assert.equal(code(() => c.lettrer('411', ['E000001:1', 'E000002:2'])), 'lettrage_invalide');
  assert.equal(code(() => c.lettrer('411', ['E000001:2', 'E000002:2'])), 'lettrage_invalide');
  assert.equal(c.delettrer('411', 'A'), 2);
  assert.equal(c.lettrer('411', ['E000001:1', 'E000002:2']).code, 'B');
});

test('clôture : solde 6/7/8 vers 131/139, ouvre l’exercice suivant, à-nouveaux, exercice clos', () => {
  const c = livre();
  vente(c, '2026-02-01');
  c.saisir({ journal: 'ACH', date: '2026-02-02', libelle: 'Achat', lignes: [{ compte: '601', debit: '400' }, { compte: '401', credit: '400' }] });
  const avant = c.balance().totaux;
  const r = c.cloturerExercice('2026');
  assert.equal(r.resultat, '600.00'); assert.equal(r.nature, 'benefice');
  assert.equal(r.prochainExercice.debut, '2027-01-01'); assert.equal(r.prochainExercice.fin, '2027-12-31');
  assert.equal(c.resultat({ exercice: '2026' }).resultatNet, '0.00');
  assert.equal(c.solde('131', '2026-12-31').solde, '600.00');
  assert.equal(c.bilan({ exercice: '2026' }).equilibre, true);
  assert.equal(c.bilan({ exercice: '2027' }).equilibre, true, 'les à-nouveaux rouvrent un bilan équilibré');
  assert.equal(c.solde('411', '2027-01-01').solde, '1160.00', 'pas de double compte du report');
  assert.equal(c.verifier().ok, true);
  assert.equal(code(() => vente(c, '2026-12-01')), 'exercice_clos');
  assert.equal(code(() => c.cloturerExercice('2026')), 'exercice_clos');
  assert.equal(avant.debit, avant.credit);
  assert.equal(vente(c, '2027-02-01').numero, 'VTE-2027-00001', 'la numérotation repart par exercice');
});

test('clôture : brouillons en attente et ordre des exercices bloquent ; échec = livre inchangé', () => {
  const c = livre();
  c.saisir({ brouillon: true, journal: 'OD', date: '2026-05-01', libelle: 'x', lignes: [{ compte: '571', debit: '1' }, { compte: '101', credit: '1' }] });
  assert.equal(code(() => c.cloturerExercice('2026')), 'brouillons_en_attente');
  const d = livre(); d.ouvrirExercice({ debut: '2027-01-01', fin: '2027-12-31' });
  assert.equal(code(() => d.cloturerExercice('2027')), 'exercice_precedent_ouvert');
  const e = livre(); vente(e);
  e.ouvrirExercice({ debut: '2028-01-01', fin: '2028-12-31' });
  const etat = JSON.stringify(e.exporter());
  assert.equal(code(() => e.cloturerExercice('2026', { prochain: { debut: '2027-02-01', fin: '2028-01-31' } })), 'exercice_invalide', 'le suivant doit commencer le lendemain');
  assert.equal(JSON.stringify(e.exporter()), etat);
});

test('clôture sur perte : compte 139 ; exercice décalé et année bissextile', () => {
  const c = new ComptaLib({ maintenant: horloge, exercice: { debut: '2027-03-01', fin: '2028-02-29' } });
  c.saisir({ journal: 'ACH', date: '2027-04-01', libelle: 'Achat', lignes: [{ compte: '601', debit: '70' }, { compte: '401', credit: '70' }] });
  const r = c.cloturerExercice('2028'); // l'identifiant par défaut est l'année de fin
  assert.equal(r.nature, 'perte'); assert.equal(r.resultat, '-70.00');
  assert.deepEqual([r.prochainExercice.debut, r.prochainExercice.fin], ['2028-03-01', '2029-02-28']);
  assert.equal(c.solde('139', '2028-02-29').sens, 'debit');
});

test('exercices : chevauchement, doublon, dates', () => {
  const c = livre();
  assert.equal(code(() => c.ouvrirExercice({ debut: '2026-06-01', fin: '2027-05-31' })), 'exercice_chevauche');
  assert.equal(code(() => c.ouvrirExercice({ debut: '2027-01-01', fin: '2026-12-31' })), 'exercice_invalide');
  assert.equal(code(() => c.ouvrirExercice({ debut: '2027-01-01', fin: '2027-12-31', id: '2026' })), 'exercice_existant');
});

test('plan comptable : ajout, doublon, suppression refusée si utilisé, préfixes', () => {
  const c = livre();
  assert.equal(c.ajouterCompte('4111', 'Clients locaux').nature, 'bilan');
  assert.equal(code(() => c.ajouterCompte('4111', 'Doublon')), 'compte_existant');
  assert.equal(code(() => c.ajouterCompte('0123', 'Zéro')), 'compte_invalide');
  assert.deepEqual(c.listerComptes('411').map((x) => x.numero), ['411', '4111']);
  vente(c);
  assert.equal(code(() => c.supprimerCompte('411')), 'compte_utilise');
  assert.equal(c.supprimerCompte('4111'), true);
  assert.equal(new ComptaLib({ plan: 'vide' }).listerComptes().length, 0);
});

test('export / import : aller-retour identique, import corrompu refusé sans effet', () => {
  const c = livre();
  vente(c); vente(c, '2026-04-01');
  c.extourner('E000002');
  const snap = JSON.parse(JSON.stringify(c.exporter()));
  const d = new ComptaLib({ maintenant: horloge });
  d.importer(snap);
  assert.deepEqual(d.exporter(), snap);
  assert.equal(d.balance().totaux.debit, c.balance().totaux.debit);
  assert.equal(vente(d, '2026-05-01').numero, 'VTE-2026-00004', 'la numérotation continue après import (l’extourne a pris le n° 3)');
  const faux = JSON.parse(JSON.stringify(snap));
  faux.ecritures[0].lignes[0].debit = '1.00';
  const avant = JSON.stringify(d.exporter());
  assert.equal(code(() => d.importer(faux)), 'import_incoherent');
  assert.equal(code(() => d.importer('{pas du json')), 'import_invalide');
  assert.equal(code(() => d.importer({ format: 'autre' })), 'import_invalide');
  assert.equal(JSON.stringify(d.exporter()), avant);
});

test('vérification d’intégrité : numérotation discontinue détectée', () => {
  const c = livre();
  vente(c); vente(c);
  const snap = JSON.parse(JSON.stringify(c.exporter()));
  snap.ecritures[0].numero = 'VTE-2026-00005';
  assert.equal(code(() => new ComptaLib().importer(snap)), 'import_incoherent');
});

test('CSV : séparateur, CRLF, protection contre l’injection de formule', () => {
  const c = livre();
  c.saisir({ journal: 'OD', date: '2026-02-01', libelle: '=HYPERLINK("x")', piece: 'a;b', lignes: [{ compte: '571', debit: '10' }, { compte: '101', credit: '10' }] });
  const csv = c.exporterCsv('journal');
  assert.ok(csv.endsWith('\r\n'));
  assert.ok(csv.includes('"\'=HYPERLINK(""x"")"'), csv);
  assert.ok(csv.includes('"a;b"'));
  assert.equal(c.exporterCsv('balance').split('\r\n').length, 4);
  assert.equal(code(() => c.exporterCsv('autre')), 'argument_invalide');
});

test('grands montants : aucune perte de précision au-delà de 2^53', () => {
  const c = livre();
  const m = '999999999999999.99';
  c.saisir({ journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: [{ compte: '521', debit: m }, { compte: '101', credit: m }] });
  assert.equal(c.solde('521').solde, m);
  assert.equal(c.balance().equilibre, true);
});

test('devise sans décimales (XOF) : montants entiers', () => {
  const c = new ComptaLib({ devise: { code: 'xof', decimales: 0 }, exercice: { debut: '2026-01-01', fin: '2026-12-31' } });
  assert.equal(c.devise.code, 'XOF');
  c.saisir({ journal: 'OD', date: '2026-02-01', libelle: 'x', lignes: [{ compte: '521', debit: '1500' }, { compte: '101', credit: '1500' }] });
  assert.equal(c.solde('521').solde, '1500');
});
