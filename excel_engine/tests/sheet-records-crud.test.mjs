import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInterfaces } from '../src/interface-generator.mjs';
import { recalculateWorkbook } from '../src/formula-runtime.mjs';
import { readCell } from '../src/standalone-runtime.mjs';
import { createWorkbookHost } from '../src/excel-script-host.mjs';
import { createSheetRecord, updateSheetRecord, deleteSheetRecord, listSheetRecords, sheetRecordInfo, uniqueFieldNames, findDuplicate, appendSheetRow, DuplicateError } from '../src/sheet-records.mjs';

const f = (formula) => ({ value: { value: null, formula } });
const s = (v) => ({ value: v, type: 's' });

/** Feuille « Utilisateurs » : Login / Nom / Email / Role, 2 utilisateurs existants. */
function users() {
  const sheet = { name: 'Utilisateurs', range: 'A1:D3', cells: {
    A1: s('Login'), B1: s('Nom'), C1: s('Email'), D1: s('Role'),
    A2: s('awa'), B2: s('Awa Diallo'), C2: s('awa@x.org'), D2: s('admin'),
    A3: s('ben'), B3: s('Ben Kone'), C3: s('ben@x.org'), D3: s('user'),
  } };
  const generated = generateInterfaces({ sheets: [sheet] });
  const project = { excelWorkbook: { sheets: [sheet], definedNames: [] }, excelTables: [{ name: 'Utilisateurs', columns: [], rows: [] }], dataModels: generated.dataModels };
  recalculateWorkbook(project.excelWorkbook.sheets, {});
  return { project, model: project.dataModels[0] };
}

test('un doublon sur le login (champ d\'identification d\'un compte) est refusé, casse et espaces ignorés', () => {
  const { project, model } = users();
  assert.ok(uniqueFieldNames(model).includes('login'));
  assert.ok(uniqueFieldNames(model).includes('email'));
  assert.throws(() => createSheetRecord(project, model, { login: '  AWA ', nom: 'Autre', email: 'autre@x.org' }), (e) => e instanceof DuplicateError && /« Login » = « AWA » existe déjà \(ligne 2\)/.test(e.message));
  assert.throws(() => createSheetRecord(project, model, { login: 'new', email: 'BEN@x.org' }), /« Email » .* existe déjà \(ligne 3\)/);
  assert.equal(listSheetRecords(project, model).length, 2); // rien n'a été écrit
  assert.equal(readCell(project, 'Utilisateurs', 'A4'), null);
});

test('ajout valide : écrit à la ligne suivante, annonce la suivante et trim les textes', () => {
  const { project, model } = users();
  assert.deepEqual({ next: sheetRecordInfo(project, model).nextRow, count: sheetRecordInfo(project, model).count }, { next: 4, count: 2 });
  const created = createSheetRecord(project, model, { login: ' chi ', nom: 'Chi', email: 'chi@x.org', role: 'user' });
  assert.equal(created.row, 4);
  assert.equal(created.next, 5);
  assert.equal(readCell(project, 'Utilisateurs', 'A4'), 'chi');
  assert.equal(sheetRecordInfo(project, model).count, 3);
  assert.equal(project.excelTables[0].rows.find((r) => r.row === 4).values.col1, 'chi');
});

test('une ligne entièrement vide est refusée', () => {
  const { project, model } = users();
  assert.throws(() => createSheetRecord(project, model, {}), /Aucune valeur à enregistrer/);
  assert.throws(() => createSheetRecord(project, model, { login: '   ', nom: '' }), /Aucune valeur à enregistrer/);
});

test('la modification ne peut pas créer de doublon, mais peut garder sa propre valeur', () => {
  const { project, model } = users();
  assert.throws(() => updateSheetRecord(project, model, 'row:3', { login: 'awa' }), /existe déjà \(ligne 2\)/);
  updateSheetRecord(project, model, 'row:3', { login: 'ben', nom: 'Ben K.' }); // même login que lui-même : accepté
  assert.equal(readCell(project, 'Utilisateurs', 'B3'), 'Ben K.');
});

test('champ `unique: false` désactive la règle ; `unique: true` l\'impose', () => {
  const { project, model } = users();
  model.fields.find((x) => x.name === 'email').unique = false;
  createSheetRecord(project, model, { login: 'zed', email: 'awa@x.org' }); // e-mail déjà utilisé mais non unique
  model.fields.find((x) => x.name === 'nom').unique = true;
  assert.throws(() => createSheetRecord(project, model, { login: 'zoe', nom: 'awa diallo' }), /« Nom » .* existe déjà/);
});

test('sans champ unique : seule une ligne strictement identique est un doublon', () => {
  const sheet = { name: 'Lignes', range: 'A1:B2', cells: { A1: s('Article'), B1: s('Qte'), A2: s('x'), B2: { value: 1, type: 'n' } } };
  const g = generateInterfaces({ sheets: [sheet] });
  const project = { excelWorkbook: { sheets: [sheet] }, dataModels: g.dataModels };
  const model = project.dataModels[0];
  createSheetRecord(project, model, { article: 'x', qte: 2 }); // même article, autre quantité : accepté
  assert.throws(() => createSheetRecord(project, model, { article: 'X', qte: 2 }), /cette ligne existe déjà \(ligne 3\)/);
});

test('findDuplicate ignore les valeurs vides', () => {
  assert.equal(findDuplicate(['a'], { a: '' }, [{ id: 'row:2', values: { a: '' } }]), null);
});

/* ---------- commandes « enregistrement-* » (feuille quelconque, sans modèle) ---------- */

function workbook({ withTable = true, footer = false } = {}) {
  const sheet = { name: 'Users', range: 'A1:C3', cells: {
    A1: s('Login'), B1: s('Mot de passe'), C1: s('Total connexions'),
    A2: s('admin'), B2: s('1234'), C2: { value: 3, type: 'n' },
    A3: s('caisse'), B3: s('abc'), C3: { value: 5, type: 'n' },
  } };
  if (footer) { sheet.cells.A4 = s('Total'); sheet.cells.C4 = f('=SUM(C2:C3)'); }
  const project = { excelWorkbook: { sheets: [sheet], definedNames: [] }, excelPackage: { inventory: { sheets: withTable ? [{ name: 'Users', features: { tables: [{ name: 'UTILISATEUR', ref: 'A1:C3' }] } }] : [] } } };
  recalculateWorkbook(project.excelWorkbook.sheets, {});
  return { project, host: createWorkbookHost(project, {}) };
}

test('record.find détecte un doublon (casse/accents/espaces ignorés) et renvoie la ligne', () => {
  const { host } = workbook();
  assert.equal(host.workbook('record.find', ['Users', 'Login', '  ADMIN ']), '2');
  assert.equal(host.workbook('record.find', ['Users', 'login', 'inconnu']), '');
  assert.equal(host.workbook('record.find', ['users', 'Mot de passe', 'abc', 'Login', 'caisse']), '3'); // plusieurs colonnes : toutes doivent égaler
  assert.equal(host.workbook('record.find', ['Users', 'Login', 'admin', 'Mot de passe', 'faux']), '');
});

test('record.add écrit à la ligne suivante, étend le tableau Excel et renvoie le numéro', () => {
  const { project, host } = workbook();
  assert.equal(host.workbook('record.next', ['Users']), '4');
  const row = host.workbook('record.add', ['Users', 'Login', 'marie', 'Mot de passe', 'x1', 'Total connexions', '7']);
  assert.equal(row, '4');
  assert.equal(readCell(project, 'Users', 'A4'), 'marie');
  assert.equal(readCell(project, 'Users', 'C4'), 7); // « 7 » texte écrit comme un nombre
  assert.equal(project.excelPackage.inventory.sheets[0].features.tables[0].ref, 'A1:C4');
  assert.equal(host.workbook('record.count', ['Users']), '3');
  assert.equal(host.workbook('record.next', ['Users']), '5');
  // la ligne suivante tombe à la ligne 5 : « aller au suivant »
  assert.equal(host.workbook('record.add', ['Users', 'Login', 'paul']), '5');
});

test('record.add n\'applique aucun contrôle de doublon, record.add-unique oui', () => {
  const { host } = workbook();
  host.workbook('record.add', ['Users', 'Login', 'admin']); // accepté (écriture brute, comme Excel)
  assert.throws(() => host.workbook('record.add-unique', ['Users', 'Login', 'CAISSE', 'Mot de passe', 'z']), /Doublon : « Login » = « CAISSE » existe déjà \(ligne 3\)/);
  assert.equal(host.workbook('record.add-unique', ['Users', 'Login', 'nouveau', 'Mot de passe', 'z']), '5');
});

test('record.add refuse une ligne vide, une colonne inconnue et des arguments dépareillés', () => {
  const { host } = workbook();
  assert.throws(() => host.workbook('record.add', ['Users', 'Login', '  ']), /Aucune valeur à enregistrer/);
  assert.throws(() => host.workbook('record.add', ['Users', 'Email', 'a@b.c']), /Colonne « Email » introuvable.*colonnes : Login, Mot de passe, Total connexions/);
  assert.throws(() => host.workbook('record.add', ['Users', 'Login']), /par paires/);
  assert.throws(() => host.workbook('record.add', ['Nope', 'Login', 'a']), /Feuille introuvable/);
});

test('record.update et record.delete (les lignes du dessous remontent, le tableau rétrécit)', () => {
  const { project, host } = workbook();
  host.workbook('record.update', ['Users', '3', 'Mot de passe', 'nouveau']);
  assert.equal(readCell(project, 'Users', 'B3'), 'nouveau');
  assert.equal(readCell(project, 'Users', 'A3'), 'caisse');
  assert.throws(() => host.workbook('record.update', ['Users', '9', 'Login', 'x']), /n’existe plus/);
  host.workbook('record.delete', ['Users', '2']);
  assert.equal(readCell(project, 'Users', 'A2'), 'caisse');
  assert.equal(project.excelPackage.inventory.sheets[0].features.tables[0].ref, 'A1:C2');
  assert.equal(host.workbook('record.count', ['Users']), '1');
  host.workbook('record.delete', ['Users', '2']); // dernière ligne : vidée, l'en-tête reste
  assert.equal(host.workbook('record.count', ['Users']), '0');
  assert.equal(host.workbook('record.add', ['Users', 'Login', 'z']), '2');
});

test('feuille avec formules dans les données et ligne Total : la formule est recopiée, le total s\'étend', () => {
  const sheet = { name: 'Ventes', range: 'A1:C4', cells: {
    A1: s('Article'), B1: s('Prix'), C1: s('Double'),
    A2: s('x'), B2: { value: 5, type: 'n' }, C2: f('=B2*2'),
    A3: s('y'), B3: { value: 7, type: 'n' }, C3: f('=B3*2'),
    A4: s('Total'), B4: f('=SUM(B2:B3)'), C4: f('=SUM(C2:C3)'),
  } };
  const project = { excelWorkbook: { sheets: [sheet], definedNames: [] } };
  recalculateWorkbook(project.excelWorkbook.sheets, {});
  assert.equal(appendSheetRow(project, 'Ventes', ['Article', 'z', 'Prix', '9']), 4);
  assert.equal(readCell(project, 'Ventes', 'C4'), 18);
  assert.equal(readCell(project, 'Ventes', 'A5'), 'Total');
  assert.equal(readCell(project, 'Ventes', 'B5'), 21);
  assert.equal(readCell(project, 'Ventes', 'C5'), 42);
});

test('un zéro initial est conservé (téléphone) et un nombre décimal avec virgule est lu', () => {
  const { project, host } = workbook();
  host.workbook('record.add', ['Users', 'Login', 'tel', 'Mot de passe', '0612345', 'Total connexions', '2,5']);
  assert.equal(readCell(project, 'Users', 'B4'), '0612345');
  assert.equal(readCell(project, 'Users', 'C4'), 2.5);
});
