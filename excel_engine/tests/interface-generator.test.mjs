import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateInterfaces, sanitizeId, prettify } from '../src/interface-generator.mjs';
import { parseUserForm } from '../src/userform-parser.mjs';

const fixtures = path.join(import.meta.dirname, 'fixtures');
const epargne = JSON.parse(fs.readFileSync(path.join(fixtures, 'modele-epargne.sheets.json'), 'utf8')).sheets;
const byName = (g, name) => g.interfaces.find((i) => i.name === name);
const overlap = (a, b) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);

test('chaque feuille du classeur Épargne devient une interface, avec le bon rôle', () => {
  const g = generateInterfaces({ sheets: epargne });
  assert.deepEqual(g.sheetInterfaces.map((s) => [s.source, s.kind]), [
    ['Feuille Accueil', 'text'], ['Feuille TableauDeBord', 'dashboard'], ['Feuille Clients', 'table'],
    ['Feuille Transactions', 'table'], ['Feuille Rapport', 'report'],
  ]);
  assert.deepEqual(g.interfaces.map((i) => i.name), ['Accueil', 'Tableau de bord', 'Clients', 'Transactions', 'Rapport']);
  assert.equal(g.mainInterfaceId, 'if_accueil');
});

test('les feuilles de données deviennent des modèles SQLite typés avec clé primaire', () => {
  const g = generateInterfaces({ sheets: epargne });
  assert.deepEqual(g.dataModels.map((m) => m.id), ['clients', 'transactions']);
  const clients = g.dataModels[0];
  assert.equal(clients.persistence, 'sqlite');
  const type = (m, n) => m.fields.find((f) => f.name === n).type;
  assert.equal(clients.fields[0].primaryKey, true);
  assert.equal(type(clients, 'date_inscription'), 'DATE');
  assert.equal(type(clients, 'telephone'), 'PHONE');
  const tx = g.dataModels[1];
  assert.equal(type(tx, 'date_heure'), 'DATETIME');
  assert.equal(type(tx, 'montant'), 'number');
  assert.equal(tx.fields.find((f) => f.primaryKey).name, 'id_transaction');
});

test('les valeurs DEPOT/RETRAIT sont déduites des SUMIF, les listes par défaut sont signalées', () => {
  const g = generateInterfaces({ sheets: epargne });
  const type = g.dataModels[1].fields.find((f) => f.name === 'type');
  assert.equal(type.type, 'DROPDOWN');
  assert.deepEqual(type.options, ['DEPOT', 'RETRAIT']);
  assert.deepEqual(g.assumptions.map((a) => a.field).sort(), ['sexe', 'statut']);
});

test('la colonne ID_Client des transactions est reliée à la clé des clients', () => {
  const g = generateInterfaces({ sheets: epargne });
  assert.equal(g.dataRelations.length, 1);
  const r = g.dataRelations[0];
  assert.deepEqual([r.parentModelId, r.parentField, r.childModelId, r.childField, r.type], ['clients', 'id_client', 'transactions', 'id_client', 'one-to-many']);
});

test('le formulaire de saisie enregistre dans le modèle via data-create', () => {
  const g = generateInterfaces({ sheets: epargne });
  const page = byName(g, 'Clients');
  const table = page.widgets.find((w) => w.type === 'table');
  assert.equal(table.binding.modelId, 'clients');
  assert.equal(table.tableColumns.length, 10);
  const save = page.widgets.find((w) => w.name === 'enregistrer');
  const action = save.events[0].actions[0];
  assert.equal(action.type, 'data-create');
  assert.equal(action.values.nom, '{{saisie_nom}}');
  for (const ref of Object.values(action.values)) assert.ok(page.widgets.some((w) => `{{${w.name}}}` === ref), `${ref} doit désigner un composant`);
});

test('le tableau de bord lie les KPI exacts et signale ceux qui ne le sont pas', () => {
  const g = generateInterfaces({ sheets: epargne });
  const m = Object.fromEntries(g.kpiMappings.map((k) => [k.label, k]));
  assert.equal(m['Nombre de clients'].status, 'bound');
  assert.deepEqual([m['Nombre de clients'].model, m['Nombre de clients'].aggregation], ['clients', 'count']);
  assert.equal(m['Total des dépôts'].status, 'needs_review');
  assert.deepEqual(m['Total des dépôts'].filter, { field: 'type', equals: 'DEPOT' });
  const kpi = byName(g, 'Tableau de bord').widgets.find((w) => w.name === 'kpi_nombre_de_clients');
  assert.equal(kpi.kpiDataModelId, 'clients');
  assert.equal(kpi.kpiAggregation, 'count');
});

test('la formule suspecte « Solde global = B3-B4 » du classeur source est détectée', () => {
  const g = generateInterfaces({ sheets: epargne });
  assert.ok(g.diagnostics.some((d) => d.code === 'SOURCE_FORMULA_SUSPECT' && d.cell === 'B6'));
  assert.equal(g.kpiMappings.find((k) => k.label === 'Solde global').suspect, true);
});

test('le rapport sépare critères et totaux, et se rattache au bon modèle', () => {
  const g = generateInterfaces({ sheets: epargne });
  const page = byName(g, 'Rapport');
  assert.deepEqual(page.widgets.filter((w) => w.name.startsWith('critere_')).map((w) => w.name), ['critere_date_debut', 'critere_date_fin', 'critere_id_client', 'critere_type']);
  assert.deepEqual(page.widgets.find((w) => w.name === 'critere_type').options, ['DEPOT', 'RETRAIT']);
  assert.equal(page.widgets.filter((w) => w.type === 'kpi').length, 3);
  assert.equal(page.widgets.find((w) => w.type === 'table').binding.modelId, 'transactions');
  assert.ok(g.diagnostics.some((d) => d.code === 'REPORT_LOGIC_NOT_IMPORTED'));
});

test('aucune interface générée ne déborde du canvas ni ne superpose des composants', () => {
  const g = generateInterfaces({ sheets: epargne });
  for (const i of g.interfaces) {
    const ids = new Set(i.widgets.map((w) => w.id));
    assert.equal(ids.size, i.widgets.length, `${i.name} : identifiants uniques`);
    for (const w of i.widgets) assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.width <= i.canvas.width && w.y + w.height <= i.canvas.height, `${i.name}/${w.name} dans le canvas`);
    for (let a = 0; a < i.widgets.length; a++) for (let b = a + 1; b < i.widgets.length; b++) { const wa = i.widgets[a], wb = i.widgets[b]; const contains = (panel, child) => panel.type === 'panel' && child.x >= panel.x && child.y >= panel.y && child.x + child.width <= panel.x + panel.width && child.y + child.height <= panel.y + panel.height; if (contains(wa, wb) || contains(wb, wa)) continue; assert.ok(!overlap(wa, wb), `${i.name} : ${wa.name} / ${wb.name}`); }
  }
});

test('chaque interface porte une barre de navigation vers toutes les autres', () => {
  const g = generateInterfaces({ sheets: epargne });
  for (const i of g.interfaces) {
    const targets = i.widgets.filter((w) => w.buttonAction?.type === 'open-interface').map((w) => w.buttonAction.targetInterfaceId);
    assert.deepEqual(targets, g.interfaces.map((x) => x.id));
  }
});

const cell = (value, extra = {}) => ({ value, type: typeof value === 'number' ? 'n' : 's', numberFormat: null, ...extra });
const formula = (f) => ({ value: { value: null, formula: f }, type: 'n', numberFormat: null });

test('les lignes de données deviennent un seed typé ; les dates sont normalisées', () => {
  const sheets = [{ name: 'Produits', cells: {
    A1: cell('Code'), B1: cell('Libellé'), C1: cell('Prix'), D1: cell('Date_Achat'),
    A2: cell('P1'), B2: cell('Stylo'), C2: cell(2.5), D2: cell(new Date('2026-03-05T00:00:00Z')),
    A3: cell('P2'), B3: cell('Cahier'), C3: cell(4), D3: cell(new Date('2026-03-06T00:00:00Z')),
    A4: cell(''), B4: cell('Sans code'), C4: cell(1),
  } }, { name: 'Synthese', cells: {
    A1: cell('Titre'), A3: cell('Prix total'), B3: formula('=SUM(Produits!C:C)'), A4: cell('Prix moyen'), B4: formula('=AVERAGE(Produits!C2:C1000)'),
  } }];
  const g = generateInterfaces({ sheets });
  const model = g.dataModels[0];
  assert.deepEqual(model.seed, [{ code: 'P1', libelle: 'Stylo', prix: 2.5, date_achat: '2026-03-05' }, { code: 'P2', libelle: 'Cahier', prix: 4, date_achat: '2026-03-06' }]);
  assert.equal(typeof model.seed[0].prix, 'number');
  assert.equal(model.fields.find((f) => f.name === 'prix').type, 'number');
  assert.ok(g.diagnostics.some((d) => d.code === 'SEED_ROW_SKIPPED' && d.row === 4));
  const bound = Object.fromEntries(g.kpiMappings.map((k) => [k.label, k]));
  assert.deepEqual([bound['Prix total'].status, bound['Prix total'].field, bound['Prix total'].aggregation], ['bound', 'prix', 'sum']);
  assert.deepEqual([bound['Prix moyen'].status, bound['Prix moyen'].aggregation], ['bound', 'avg']);
});

test('feuille vide ignorée, feuille masquée absente de la navigation mais convertie', () => {
  const sheets = [
    { name: 'Notes', cells: { A1: cell('Bonjour') } },
    { name: 'Vide', cells: {} },
    { name: 'Secret', state: 'hidden', cells: { A1: cell('Interne') } },
  ];
  const g = generateInterfaces({ sheets });
  assert.deepEqual(g.interfaces.map((i) => i.name), ['Notes', 'Secret']);
  assert.ok(g.diagnostics.some((d) => d.code === 'SHEET_EMPTY' && d.sheet === 'Vide'));
  const nav = g.interfaces[0].widgets.filter((w) => w.buttonAction).map((w) => w.text);
  assert.deepEqual(nav, ['Notes']);
});

test('noms : identifiants sans accents, libellés lisibles', () => {
  assert.equal(sanitizeId('Téléphone'), 'telephone');
  assert.equal(sanitizeId('2024 Ventes'), 'c_2024_ventes');
  assert.equal(prettify('TableauDeBord'), 'Tableau de bord');
  assert.equal(prettify('Date_Inscription'), 'Date inscription');
  assert.equal(prettify('ID_Client'), 'ID client');
});

/* ------------------------------------------------------------------ UserForms */

const frm = (name) => fs.readFileSync(path.join(fixtures, name), 'utf8');

test('un UserForm .frm est lu : taille, contrôles imbriqués, gestionnaires', () => {
  const f = parseUserForm(frm('frmClient.frm'), 'frmClient.frm');
  assert.equal(f.ok, true);
  assert.equal(f.caption, 'Nouveau client');
  assert.deepEqual(f.controls.map((c) => [c.type, c.name]), [['Frame', 'fraIdentite'], ['TextBox', 'txtNom'], ['CommandButton', 'btnEnregistrer']]);
  const txt = f.controls.find((c) => c.name === 'txtNom');
  assert.deepEqual([txt.x, txt.y], [Math.round((6 + 60) * 4 / 3), Math.round((6 + 18) * 4 / 3)], 'les positions du Frame parent sont cumulées');
  assert.ok('btnenregistrer_click' in f.handlers);
  assert.equal(parseUserForm('pas un formulaire').ok, false);
});

test('les UserForms deviennent des interfaces modales câblées entre elles', () => {
  const userForms = [parseUserForm(frm('frmMenu.frm')), parseUserForm(frm('frmClient.frm'))];
  const g = generateInterfaces({ sheets: epargne, userForms });
  const menu = byName(g, 'Menu principal');
  const client = byName(g, 'Nouveau client');
  assert.equal(menu.kind, 'modal'); assert.equal(client.kind, 'modal');
  assert.deepEqual(menu.widgets.find((w) => w.name === 'btn_nouveau_client').events[0].actions, [{ type: 'open-interface', targetInterfaceId: client.id }]);
  assert.deepEqual(menu.widgets.find((w) => w.name === 'btn_quitter').events[0].actions, [{ type: 'close-interface' }]);
  assert.ok(!menu.widgets.some((w) => w.name === 'img_logo'), 'contrôle Image non supporté ignoré');
  assert.ok(g.diagnostics.some((d) => d.code === 'USERFORM_CONTROL_UNSUPPORTED' && d.control === 'imgLogo'));
});

test('une écriture VBA dans Sheets("Clients") devient un data-create à valider', () => {
  const g = generateInterfaces({ sheets: epargne, userForms: [parseUserForm(frm('frmClient.frm'))] });
  const save = byName(g, 'Nouveau client').widgets.find((w) => w.name === 'btn_enregistrer');
  assert.deepEqual(save.events[0].actions, [{ type: 'data-create', modelId: 'clients', values: { nom: '{{txt_nom}}' } }, { type: 'close-interface' }]);
  assert.ok(g.diagnostics.some((d) => d.code === 'USERFORM_DATA_WRITE_INFERRED'));
});

test('un UserForm exporté au format VB.UserForm est lu avec des coordonnées twips', () => {
  const source = `VERSION 5.00\nBegin VB.UserForm frmTest\n   Caption = \"Test\"\n   ClientWidth = 4500\n   ClientHeight = 3000\n   Begin VB.CommandButton cmdOK\n      Caption=\"OK\": Left=600: Top=900: Width=1800: Height=360\n   End\nEnd\nAttribute VB_Name = \"frmTest\"\nPrivate Sub cmdOK_Click()\nEnd Sub`;
  const form = parseUserForm(source, 'frmTest.frm');
  assert.equal(form.ok, true);
  assert.equal(form.controls[0].name, 'cmdOK');
  assert.deepEqual([form.controls[0].x, form.controls[0].y, form.controls[0].width, form.controls[0].height], [40, 60, 120, 24]);
});

test('les interfaces de feuilles utilisent un menu latéral BERKIOS et décalent le contenu', () => {
  const g = generateInterfaces({ sheets: epargne });
  const home = byName(g, 'Accueil');
  assert.ok(home.widgets.some((w) => w.name === 'menu_lateral' && w.type === 'panel'));
  assert.ok(home.widgets.some((w) => w.name.startsWith('nav_')));
  assert.ok(home.widgets.filter((w) => !w.name.startsWith('nav_') && w.name !== 'menu_lateral' && w.name !== 'menu_titre').every((w) => w.x >= 248));
});
