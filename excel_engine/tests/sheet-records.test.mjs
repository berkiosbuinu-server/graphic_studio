import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInterfaces } from '../src/interface-generator.mjs';
import { recalculateWorkbook } from '../src/formula-runtime.mjs';
import { readCell } from '../src/standalone-runtime.mjs';
import { resolveSheetModel, listSheetRecords, createSheetRecord, updateSheetRecord, deleteSheetRecord, fillDownFormula } from '../src/sheet-records.mjs';

const f = (formula) => ({ value: { value: null, formula } });
function build({ footer = true } = {}) {
  const clients = { name: 'Clients', range: 'A1:C4', cells: {
    A1: { value: 'ID_Client', type: 's' }, B1: { value: 'Nom', type: 's' }, C1: { value: 'Solde', type: 's' },
    A2: { value: 'C001', type: 's' }, B2: { value: 'Awa', type: 's' }, C2: { value: 100, type: 'n' },
    A3: { value: 'C002', type: 's' }, B3: { value: 'Ben', type: 's' }, C3: { value: 250, type: 'n' },
  } };
  const synth = { name: 'Synthese', range: 'A1:B2', cells: { A1: { value: 'Total soldes', type: 's' }, B1: f('=SUM(Clients!C2:C3)'), A2: { value: 'Nb clients', type: 's' }, B2: f('=COUNTA(Clients!A2:A3)') } };
  const generated = generateInterfaces({ sheets: [clients, synth] }); // modèle dérivé avant l'ajout du total (une feuille avec formule est vue comme « grille »)
  if (footer) { clients.cells.A4 = { value: 'Total', type: 's' }; clients.cells.C4 = f('=SUM(C2:C3)'); }
  const project = { excelWorkbook: { sheets: [clients, synth], definedNames: [] }, excelTables: [{ name: 'Clients', columns: [], rows: [] }], dataModels: generated.dataModels };
  recalculateWorkbook(project.excelWorkbook.sheets, {});
  return { project, model: project.dataModels.find((m) => m.id === 'clients') };
}

test('le modèle importé est relié à sa feuille et ses lignes existantes sont lisibles', () => {
  const { project, model } = build();
  const link = resolveSheetModel(project, model);
  assert.equal(link.headerRow, 1);
  assert.deepEqual(link.columns.map((c) => c.field), ['id_client', 'nom', 'solde']);
  const rows = listSheetRecords(project, model);
  assert.deepEqual(rows.map((r) => r.id), ['row:2', 'row:3']); // la ligne « Total » n'est pas un enregistrement
  assert.equal(rows[1].values.nom, 'Ben');
});

test('un ajout est écrit dans la feuille, sous les données, et les totaux le prennent en compte', () => {
  const { project, model } = build();
  const created = createSheetRecord(project, model, { id_client: 'C003', nom: 'Chi', solde: 50 });
  assert.equal(created.id, 'row:4');
  assert.equal(readCell(project, 'Clients', 'B4'), 'Chi');
  assert.equal(readCell(project, 'Clients', 'A5'), 'Total'); // la ligne de total est repoussée
  assert.equal(readCell(project, 'Clients', 'C5'), 400); // SOMME étendue : 100 + 250 + 50
  assert.equal(readCell(project, 'Synthese', 'B1'), 400); // formule d'une autre feuille étendue aussi
  assert.equal(readCell(project, 'Synthese', 'B2'), 3);
  assert.equal(listSheetRecords(project, model).length, 3);
  const table = project.excelTables[0];
  assert.equal(table.rows.find((r) => r.row === 4).values.col2, 'Chi'); // excelTables reconstruit
});

test('un ajout recopie les formules des colonnes non saisies', () => {
  const sheet = { name: 'Lignes', range: 'A1:C3', cells: {
    A1: { value: 'Article', type: 's' }, B1: { value: 'Prix', type: 's' }, C1: { value: 'Double', type: 's' },
    A2: { value: 'x', type: 's' }, B2: { value: 5, type: 'n', numberFormat: '0.00' }, C2: { value: 10, type: 'n' },
    A3: { value: 'y', type: 's' }, B3: { value: 7, type: 'n', numberFormat: '0.00' }, C3: { value: 14, type: 'n' },
  } };
  const g = generateInterfaces({ sheets: [sheet] }); // le modèle est dérivé de valeurs ; la colonne calculée est ajoutée ensuite
  sheet.cells.C2 = f('=B2*2'); sheet.cells.C3 = f('=B3*2');
  const project = { excelWorkbook: { sheets: [sheet] }, dataModels: g.dataModels };
  recalculateWorkbook(project.excelWorkbook.sheets, {});
  createSheetRecord(project, project.dataModels[0], { article: 'z', prix: 9 });
  assert.equal(readCell(project, 'Lignes', 'C4'), 18);
  assert.equal(sheet.cells.B4.numberFormat, '0.00');
});

test('une modification met à jour la cellule et recalcule', () => {
  const { project, model } = build();
  updateSheetRecord(project, model, 'row:3', { solde: 1000 });
  assert.equal(readCell(project, 'Clients', 'C3'), 1000);
  assert.equal(readCell(project, 'Clients', 'C4'), 1100);
  assert.equal(readCell(project, 'Clients', 'B3'), 'Ben'); // champs non fournis conservés
  assert.throws(() => updateSheetRecord(project, model, 'row:9', { solde: 1 }), /n’existe plus/);
});

test('une suppression retire la ligne, remonte le reste et ajuste les formules', () => {
  const { project, model } = build();
  deleteSheetRecord(project, model, 'row:2');
  assert.deepEqual(listSheetRecords(project, model).map((r) => r.values.nom), ['Ben']);
  assert.equal(readCell(project, 'Clients', 'A3'), 'Total');
  assert.equal(readCell(project, 'Clients', 'C3'), 250);
  assert.equal(readCell(project, 'Synthese', 'B1'), 250);
});

test('supprimer la dernière ligne puis en ajouter une reste cohérent (aucun #REF!)', () => {
  const { project, model } = build({ footer: false });
  deleteSheetRecord(project, model, 'row:3');
  deleteSheetRecord(project, model, 'row:2');
  assert.equal(listSheetRecords(project, model).length, 0);
  createSheetRecord(project, model, { id_client: 'C009', nom: 'Zed', solde: 5 });
  assert.equal(readCell(project, 'Clients', 'B2'), 'Zed');
  assert.equal(readCell(project, 'Synthese', 'B1'), 5);
  assert.equal(readCell(project, 'Synthese', 'B2'), 1);
});

test('fillDownFormula décale seulement les lignes relatives', () => {
  assert.equal(fillDownFormula('=B2*$D$1+SUM(C2:C5)+"A2"', 2), '=B4*$D$1+SUM(C4:C7)+"A2"');
  assert.equal(fillDownFormula('=Autre!A2+LOG10(3)', 1), '=Autre!A3+LOG10(3)');
});

test('un modèle sans feuille correspondante est refusé explicitement', () => {
  const { project } = build();
  assert.equal(resolveSheetModel(project, { id: 'x', name: 'Inconnue', fields: [{ name: 'a' }] }), null);
  assert.throws(() => createSheetRecord(project, { id: 'x', name: 'Inconnue', fields: [{ name: 'a' }] }, {}), /Aucune feuille/);
});
