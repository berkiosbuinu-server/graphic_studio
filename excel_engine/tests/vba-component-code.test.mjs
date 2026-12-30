import test from 'node:test';
import assert from 'node:assert/strict';
import { translateVbaModule } from '../src/vba-component-translator.mjs';
import { renderBindingReport, bindVbaMacros, MACROS_BEGIN, MACROS_END, parseMacroReference } from '../src/macro-binding.mjs';
import { createWorkbookHost } from '../src/excel-script-host.mjs';

const MODULE = `Attribute VB_Name = "Module1"
Sub accueil()
Sheets("ACCUEIL").Activate
End Sub
Sub numerofacture()
If WorksheetFunction.Count(Range("VENTE[NUMERO]")) = 0 Then
Range("G7") = 1
Else
Range("G7") = WorksheetFunction.Max(Range("VENTE[NUMERO]")) + 1
End If
End Sub
Sub bizarre()
Selection.SpecialCells(xlCellTypeBlanks).Select
End Sub
`;
const FORM = `Private Sub OK_Click()
If Nom.Value = "" Then
MsgBox "Nom manquant", vbCritical
Exit Sub
End If
MsgBox "Bonjour"
End Sub
Private Sub UserForm_QueryClose(Cancel As Integer, CloseMode As Integer)
End Sub
`;
const THISWB = `Private Sub Workbook_Open()
UserForm1.Show
End Sub
`;
const cell = (value, extra = {}) => ({ value, type: typeof value === 'number' ? 'n' : 's', numberFormat: null, style: null, hyperlink: null, comment: [], ...extra });
function project() {
  const iface = (id, name, widgets = [], extra = {}) => ({ id, name, kind: 'page', canvas: { width: 800, height: 600 }, widgets, ...extra });
  const button = { id: 'if_a__b1', type: 'button', name: 'groupe_1', text: 'Accueil', excelDrawing: { kind: 'group', macro: 'Module1.accueil' }, buttonAction: { type: 'open-interface', targetInterfaceId: 'if_accueil' } };
  const bad = { id: 'if_a__b2', type: 'button', name: 'groupe_2', text: 'Inconnue', excelDrawing: { kind: 'group', macro: 'Module9.nexistepas' } };
  const numero = { id: 'if_a__b3', type: 'button', name: 'groupe_3', text: 'N°', excelDrawing: { kind: 'group', macro: 'numerofacture' } };
  const p = {
    primaryLanguage: 'fr', mainInterfaceId: 'if_form', activeInterfaceId: 'if_form', events: [{ id: 'old' }],
    interfaces: [iface('if_accueil', 'ACCUEIL'), iface('if_a', 'VENTE', [button, bad, numero], { script: { language: 'fr', source: '# mon code\nfonction mien\n  dire "x"\n' } }),
      iface('if_form', 'Connexion', [{ id: 'if_form__ok', type: 'button', name: 'ok', text: 'OK' }, { id: 'if_form__nom', type: 'input', name: 'nom' }], { kind: 'modal', sourceForm: 'UserForm1' })],
    excelPackage: { inventory: { sheets: [{ name: 'VENTE', features: { tables: [{ name: 'VENTE', ref: 'B2:C3' }] } }] } },
    excelWorkbook: { sheets: [{ name: 'ACCUEIL', state: 'visible', cells: {} }, { name: 'VENTE', state: 'visible', cells: { B2: cell('NUMERO'), C2: cell('CLIENT'), B3: cell(7), C3: cell('X') } }] },
    excelTranslation: { macros: [{ name: 'Module1.bas', sourceFile: 'Module1.bas', source: MODULE }, { name: 'UserForm1.frm', sourceFile: 'UserForm1.frm', source: FORM }, { name: 'ThisWorkbook.cls', sourceFile: 'ThisWorkbook.cls', source: THISWB }] },
  };
  p.widgets = p.interfaces[2].widgets;
  return p;
}

test('le traducteur produit des fonctions BERKIOS et garde l’intraduisible en commentaire, sans l’exécuter', () => {
  const r = translateVbaModule(MODULE, { moduleName: 'Module1', kind: 'standard', tables: new Set(['vente']), sheetInterface: n => `if_${n.toLowerCase()}` });
  const acc = r.procedures.find(p => p.name === 'accueil');
  assert.deepEqual(acc.code, ['feuille-activer "ACCUEIL"', 'aller "if_accueil"']);
  assert.equal(acc.complete, true);
  const bizarre = r.procedures.find(p => p.name === 'bizarre');
  assert.equal(bizarre.complete, false);
  assert.ok(bizarre.code.some(l => l.startsWith('# VBA non traduit')));
  assert.ok(bizarre.diagnostics.some(d => d.severity === 'error'));
});

test('parseMacroReference lit les références de macro Excel', () => {
  assert.deepEqual(parseMacroReference("'Classeur.xlsm'!Module4.demander"), { module: 'Module4', name: 'demander' });
  assert.deepEqual(parseMacroReference('accueil'), { name: 'accueil' });
  assert.equal(parseMacroReference(''), null);
});

test('la liaison attache le code aux composants et aux interfaces, de façon idempotente', () => {
  const p = project();
  const c = bindVbaMacros(p);
  const btn = p.interfaces[1].widgets[0];
  assert.match(btn.script.source, /quand clic\s+macro_accueil/);
  assert.equal(btn.buttonAction, undefined, 'l’ancienne navigation statique est remplacée par le code');
  assert.match(p.interfaces[1].widgets[2].script.source, /macro_numerofacture/, 'référence sans module');
  assert.equal(p.interfaces[1].widgets[1].script, undefined, 'macro introuvable : aucun code deviné');
  assert.equal(c.unbound.length, 1);
  assert.ok(c.diagnostics.some(d => d.code === 'MACRO_BINDING_NOT_FOUND' && d.severity === 'error'));
  const venteCode = p.interfaces[1].script.source;
  assert.ok(venteCode.startsWith('# mon code'), 'le code existant de l’interface est conservé');
  assert.match(venteCode, /fonction macro_accueil/);
  assert.match(venteCode, /fonction macro_numerofacture/);
  const form = p.interfaces[2];
  assert.match(form.script.source, /quand chargement\s+macro_workbook_open/);
  assert.match(form.script.source, /quand fermeture\s+macro_userform_queryclose/);
  assert.match(form.widgets[0].script.source, /quand clic\s+macro_ok_click/);
  assert.equal(p.events[0].supersededBy, 'excelTranslation.componentCode', 'événements hérités conservés mais marqués remplacés');
  assert.equal(p.widgets, p.interfaces.find(i => i.id === p.activeInterfaceId).widgets);
  const once = p.interfaces[1].script.source;
  bindVbaMacros(p);
  assert.equal(p.interfaces[1].script.source, once, 'relancer ne duplique rien');
  assert.equal(once.split(MACROS_BEGIN).length, 2); assert.equal(once.split(MACROS_END).length, 2);
});

test('l’hôte classeur exécute le code traduit avec l’interpréteur du Studio', async () => {
  const S = await import('../../studio/src/model/component-script.ts');
  const p = project(); bindVbaMacros(p);
  const wb = createWorkbookHost(p, { activeSheet: 'VENTE' });
  const vars = new Map(), msgs = [], inputs = { nom: '' };
  const host = { has: r => String(r).startsWith('$') || r in inputs, get: r => (String(r).startsWith('$') ? vars.get(r) : inputs[r]) ?? '',
    set: (r, v) => { String(r).startsWith('$') ? vars.set(r, String(v)) : (inputs[r] = String(v)); }, visibility() {}, open() {}, notify() {},
    goto: t => msgs.push(['goto', t]), dialog: async o => { msgs.push([o.kind || o.type, o.message]); return { action: 'ok' }; }, workbook: (a, args) => wb.workbook(a, args) };
  const run = async (iface, widget) => { const w = iface.widgets.find(x => x.id === widget); const r = S.runComponentScriptSource(w.script.source, 'click', host, iface.script.source); if (r.pending) await r.pending; return r; };
  await run(p.interfaces[1], 'if_a__b3');
  assert.equal(wb.state.activeSheet, 'VENTE');
  assert.equal(p.excelWorkbook.sheets[1].cells.G7.value, 8, 'MAX + 1 : le Else est exécuté, pas le Then');
  await run(p.interfaces[1], 'if_a__b1');
  assert.deepEqual(msgs.splice(0).filter(m => m[0] === 'goto').map(m => m[1]), ['ACCUEIL', 'if_accueil']);
  // Exit Sub : le deuxième message ne doit pas s’afficher quand le nom est vide
  await run(p.interfaces[2], 'if_form__ok');
  assert.deepEqual(msgs.splice(0), [['error', 'Nom manquant']]);
  inputs.nom = 'Zoé';
  await run(p.interfaces[2], 'if_form__ok');
  assert.deepEqual(msgs.splice(0).map(m => m[1]), ['Bonjour']);
});

test('le rapport liste chaque liaison par interface et signale l’intraduisible', () => {
  const p = project(); bindVbaMacros(p);
  const md = renderBindingReport(p);
  assert.match(md, /## Interface « VENTE » \(if_a\)/);
  assert.match(md, /Module1\.accueil \| `macro_accueil` \| oui/);
  assert.match(md, /Module9\.nexistepas/);
  assert.match(md, /Module1\.bizarre.*error/s);
  assert.match(renderBindingReport({}), /Aucune traduction/);
});

test('un ListObject OOXML nommé UTILISATEUR est résolu par le VBA et par le runtime', () => {
  const login = `Private Sub CommandButton1_Click()\nDim Tableau As ListObject\nDim Utilisateur As Range\nSet Tableau = Sheets("PARAMETRE").ListObjects("UTILISATEUR")\nSet Utilisateur = Tableau.ListColumns("NOM").DataBodyRange.Find(What:=Trim(NOM.Value), Lookat:=xlWhole)\nIf Utilisateur Is Nothing Then\nMsgBox "Nom incorrect !", vbCritical\nExit Sub\nEnd If\nIf UCase(Trim(Utilisateur.Offset(0, 1).Value)) <> UCase(Trim(MOTDEPASSE.Value)) Then\nMsgBox "Mot de passe incorrect !", vbCritical\nExit Sub\nEnd If\nMsgBox "Connexion réussie !", vbInformation, "FACTURE AUTOMATISEE"\nEnd Sub`;
  const p = {
    primaryLanguage: 'fr', mainInterfaceId: 'if_userform1',
    interfaces: [{ id: 'if_userform1', name: 'Connexion', kind: 'modal', sourceForm: 'UserForm1', widgets: [
      { id: 'nom', name: 'NOM', type: 'input' }, { id: 'motdepasse', name: 'MOTDEPASSE', type: 'input' },
      { id: 'connecter', name: 'CommandButton1', type: 'button' },
    ] }],
    excelWorkbook: { sheets: [{ name: 'PARAMETRE', state: 'visible', cells: {
      E6: cell('NOM'), F6: cell('MOT DE PASSE'), E7: cell('MASUNGA'), F7: cell(1234),
      E8: cell('BEYA'), F8: cell(2000),
    } }] },
    excelPackage: { inventory: { sheets: [{ name: 'PARAMETRE', features: { tables: [{ name: 'UTILISATEUR', ref: 'E6:F8', columns: [{ name: 'NOM' }, { name: 'MOT DE PASSE' }] }] } }] } },
    excelTranslation: { macros: [{ name: 'UserForm1.frm', sourceFile: 'UserForm1.frm', source: login }] },
  };
  const result = bindVbaMacros(p);
  assert.equal(result.summary.incomplete.length, 0);
  assert.match(p.interfaces[0].widgets[2].script.source, /macro_commandbutton1_click/);
  assert.match(p.interfaces[0].script.source, /table-chercher "UTILISATEUR" "NOM"/);
  const wb = createWorkbookHost(p, { activeSheet: 'PARAMETRE' });
  assert.equal(wb.workbook('table.find', ['UTILISATEUR', 'NOM', 'MASUNGA']), 'PARAMETRE!E7');
  assert.equal(wb.workbook('cell.read', ['PARAMETRE!F7']), '1234');
});
