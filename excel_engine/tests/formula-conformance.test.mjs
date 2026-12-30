/**
 * Tests de compatibilité Excel de BERKIOS : chaque ligne du tableau donne le résultat
 * qu'Excel produit pour la formule, sur un classeur fixe. Le moteur BERKIOS doit
 * retourner exactement la même valeur (ou la même valeur d'erreur).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormulaDetailed as evaluateFormula, recalculateWorkbook, formulaCapabilities, summarizeFormulaSupport } from '../src/formula-runtime.mjs';
import { translateFormula, supportedExcelFunctions } from '../src/formula-translator.mjs';
import { executableFunctionNames, functionCatalog, getFunction, KNOWN_UNSUPPORTED } from '../src/function-registry.mjs';
import { loadBerkiosProject, writeCell, readCell } from '../src/standalone-runtime.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cell = (value, type) => ({ value, ...(type ? { type } : {}) });
const rows = [
  ['Produit', 'Région', 'Qté', 'Prix'],
  ['Stylo', 'Nord', 10, 1.5],
  ['Cahier', 'Sud', 5, 3],
  ['Stylo', 'Sud', 20, 1.5],
  ['Crayon', 'Nord', 7, 0.8],
  ['Cahier', 'Nord', 3, 3],
];
function workbook() {
  const ventes = { name: 'Ventes', cells: {} };
  rows.forEach((row, r) => row.forEach((v, c) => { ventes.cells[`${String.fromCharCode(65 + c)}${r + 1}`] = cell(v); }));
  const taux = { name: 'Taux', cells: { A1: cell(0.2) } };
  const st = { name: 'ST', cells: { A1: cell(1), A2: cell(2), A3: cell({ value: null, formula: '=SUBTOTAL(9,A1:A2)' }), A4: cell(3), A5: cell({ value: null, formula: '=SUBTOTAL(9,A1:A4)' }) }, rows: [{ index: 2, hidden: true }] };
  return [ventes, taux, st, { name: 'Mon Classeur', cells: { A1: cell(42) } }];
}
const NAMES = [{ name: 'Taux_TVA', formula: 'Taux!$A$1' }];
const NOW = new Date(2024, 5, 15, 13, 30, 0); // 15/06/2024 13:30 (heure locale)
const run = formula => evaluateFormula(formula, workbook(), { sheet: 'Ventes', definedNames: NAMES, now: NOW });

/** [formule, résultat Excel attendu] — { error: '#N/A' } pour une valeur d'erreur Excel. */
const EXCEL_RESULTS = [
  // Priorité 1 : agrégats conditionnels
  ['=SUM(C2:C6)', 45], ['=SUMIF(A2:A6,"Stylo",C2:C6)', 30], ['=SUMIF(C2:C6,">5")', 37],
  ['=SUMIFS(C2:C6,A2:A6,"Stylo",B2:B6,"Sud")', 20], ['=SUMIF(Ventes!A:A,"Stylo",Ventes!C:C)', 30],
  ['=COUNTIF(A2:A6,"Stylo")', 2], ['=COUNTIF(A2:A6,"S*")', 2], ['=COUNTIF(C2:C6,">=7")', 3], ['=COUNTIF(A2:A6,"<>Stylo")', 3],
  ['=COUNTIFS(B2:B6,"Nord",C2:C6,">5")', 2], ['=AVERAGEIF(A2:A6,"Cahier",C2:C6)', 4],
  ['=MAXIFS(C2:C6,B2:B6,"Nord")', 10], ['=MINIFS(C2:C6,B2:B6,"Nord")', 3],
  // Priorité 1 : recherche et index
  ['=VLOOKUP("Crayon",A2:D6,4,FALSE)', 0.8], ['=VLOOKUP("Zzz",A2:D6,4,FALSE)', { error: '#N/A' }], ['=VLOOKUP("a",A2:D6,9,FALSE)', { error: '#REF!' }],
  ['=VLOOKUP(7,C2:C6,1,TRUE)', 7], ['=HLOOKUP("Qté",A1:D6,3,FALSE)', 5],
  ['=XLOOKUP("Cahier",A2:A6,C2:C6)', 5], ['=XLOOKUP("Cahier",A2:A6,C2:C6,,0,-1)', 3], ['=XLOOKUP("Zzz",A2:A6,C2:C6,"non trouvé")', 'non trouvé'],
  ['=XLOOKUP(8,C2:C6,A2:A6,"-",-1)', 'Crayon'], ['=XLOOKUP("Cr*",A2:A6,C2:C6,0,2)', 7],
  ['=INDEX(C2:C6,3)', 20], ['=INDEX(A2:D6,2,3)', 5], ['=INDEX(A2:D6,MATCH("Crayon",A2:A6,0),4)', 0.8], ['=INDEX(A2:D6,9,1)', { error: '#REF!' }],
  ['=MATCH("Sud",B2:B6,0)', 2], ['=MATCH(7,C2:C6,0)', 4], ['=MATCH(6,{1,5,9},1)', 2], ['=MATCH(6,{9,5,1},-1)', 1], ['=MATCH("Zzz",B2:B6,0)', { error: '#N/A' }],
  // Priorité 1 : texte et nombres
  ['=CONCATENATE(A2,"-",B2)', 'Stylo-Nord'], ['=LEFT("Bonjour",3)', 'Bon'], ['=RIGHT("Bonjour",4)', 'jour'], ['=MID("Bonjour",2,3)', 'onj'], ['=LEN("Bonjour")', 7], ['=LEFT("abc")', 'a'],
  ['=MOD(10,3)', 1], ['=MOD(-3,2)', 1], ['=MOD(3,-2)', -1], ['=MOD(5,0)', { error: '#DIV/0!' }], ['=INT(-2.5)', -3], ['=INT(2.9)', 2],
  ['=SUBTOTAL(9,C2:C6)', 45], ['=SUBTOTAL(1,C2:C6)', 9], ['=SUBTOTAL(2,C2:C6)', 5], ['=SUBTOTAL(4,C2:C6)', 20], ['=SUBTOTAL(5,C2:C6)', 3],
  ['=ST!A5', 6], ['=SUM(ST!A1:A4)', 9], ['=SUBTOTAL(9,ST!A1:A2)', 3], ['=SUBTOTAL(109,ST!A1:A2)', 1], ['=SUBTOTAL(99,C2:C6)', { error: '#VALUE!' }],
  // Priorité 2 : dates
  ['=DATE(2024,3,15)', 45366], ['=DATE(2024,2,30)', 45352], ['=DATE(2024,14,1)', 45689], ['=YEAR(45366)', 2024], ['=MONTH(DATE(2024,3,15))', 3], ['=DAY(DATE(2024,3,15))', 15],
  ['=TODAY()', 45458], ['=NOW()', 45458.5625], ['=YEAR(TODAY())', 2024], ['=TODAY()-DATE(2024,6,1)', 14],
  ['=EDATE(DATE(2024,1,31),1)', 45351], ['=EOMONTH(DATE(2024,1,15),0)', 45322], ['=WEEKDAY(DATE(2024,3,15))', 6], ['=WEEKDAY(DATE(2024,3,15),2)', 5],
  ['=DAYS(DATE(2024,3,15),DATE(2024,3,1))', 14], ['=HOUR(NOW())', 13], ['=MINUTE(NOW())', 30], ['=TIME(12,0,0)', 0.5],
  // Priorité 2 : texte
  ['=TRIM("  a   b  ")', 'a b'], ['=UPPER("abc")', 'ABC'], ['=LOWER("ABC")', 'abc'], ['=PROPER("jean DUPONT")', 'Jean Dupont'],
  ['=SUBSTITUTE("a-b-c","-","+")', 'a+b+c'], ['=SUBSTITUTE("a-b-c","-","+",2)', 'a-b+c'], ['=REPLACE("abcdef",2,3,"X")', 'aXef'],
  ['=FIND("o","Bonjour")', 2], ['=SEARCH("O","Bonjour")', 2], ['=FIND("O","Bonjour")', { error: '#VALUE!' }], ['=REPT("ab",3)', 'ababab'], ['=EXACT("a","A")', false], ['=VALUE("12.5")', 12.5],
  ['=TEXTJOIN(", ",TRUE,A2:A4)', 'Stylo, Cahier, Stylo'], ['=CONCAT(A2:B3)', 'StyloNordCahierSud'],
  ['=TEXT(0.256,"0.0%")', '25.6%'], ['=TEXT(1234.567,"0.00")', '1234.57'], ['=TEXT(1234.5,"#,##0.00")', '1,234.50'], ['=TEXT(DATE(2024,3,5),"dd/mm/yyyy")', '05/03/2024'], ['=TEXT(DATE(2024,3,5),"yyyy-mm-dd")', '2024-03-05'],
  // Priorité 2 : erreurs
  ['=IFERROR(1/0,"err")', 'err'], ['=IFERROR(5,"err")', 5], ['=IFNA(VLOOKUP("Zzz",A2:D6,4,FALSE),"absent")', 'absent'], ['=IFNA(1/0,"x")', { error: '#DIV/0!' }], ['=IFNA(NA(),"x")', 'x'],
  ['=ISERROR(1/0)', true], ['=ISNA(NA())', true], ['=ISNUMBER(C2)', true], ['=ISTEXT(A2)', true], ['=ISBLANK(Z99)', true],
  ['=1/0', { error: '#DIV/0!' }], ['=1/0+1', { error: '#DIV/0!' }], ['="a"+1', { error: '#VALUE!' }], ['=SQRT(-1)', { error: '#NUM!' }], ['=SUM(A1,1/0)', { error: '#DIV/0!' }],
  ['=SUM("a")', { error: '#VALUE!' }], ['=SUM(A2:A6)', 0], ['=NOMINCONNU', { error: '#NAME?' }], ['=Absente!A1', { error: '#REF!' }], ['=SUM(A1:A2,#N/A)', { error: '#N/A' }],
  // Formules imbriquées et conditionnelles
  ['=IF(AND(C2>5,B2="Nord"),"A",IF(C2>0,"B","C"))', 'A'], ['=IF(C3>5,"x",IF(C3>2,"y","z"))', 'y'], ['=IF(OR(C2<0,C3<0),"neg","ok")', 'ok'], ['=IF(1/0,1,2)', { error: '#DIV/0!' }], ['=IF(TRUE,1,1/0)', 1],
  ['=ROUND(SUMIF(A2:A6,"Stylo",C2:C6)*1.196,1)', 35.9], ['=IFERROR(VLOOKUP("Crayon",A2:D6,4,FALSE)*C5,0)', 5.6], ['=SUM(IF(TRUE,C2,0),C3)', 15],
  ['=SUMPRODUCT(C2:C6,D2:D6)', 74.6], ['=SUMPRODUCT((A2:A6="Stylo")*C2:C6)', 30], ['=SUMPRODUCT(--(C2:C6>5))', 3],
  ['=CHOOSE(2,"a","b","c")', 'b'], ['=SWITCH(3,1,"un",3,"trois","autre")', 'trois'], ['=SWITCH(9,1,"un","autre")', 'autre'], ['=IFS(C2>100,"gros",C2>5,"moyen",TRUE,"petit")', 'moyen'],
  ['=Ventes!C2*Taux!A1', 2], ['=Taux_TVA*100', 20], ["='Mon Classeur'!A1+1", 43], ['=SUM(Ventes!C2:C3,Taux!A1)', 15.2],
  // Arithmétique et priorités d'opérateurs
  ['=-2^2', 4], ['=2^3^2', 64], ['=2^-1', 0.5], ['=50%*200', 100], ['=10/4', 2.5], ['=0.1+0.2=0.3', true], ['=1+2*3', 7], ['=(1+2)*3', 9], ['="Total: "&SUM(C2:C6)', 'Total: 45'], ['="a"<"B"', true], ['="a"="A"', true], ['=1<"a"', true], ['=TRUE>5', true],
  ['=ROUND(2.675,2)', 2.68], ['=ROUND(1.005,2)', 1.01], ['=ROUND(-2.5,0)', -3], ['=ROUND(1234,-2)', 1200], ['=ROUNDUP(2.1,0)', 3], ['=ROUNDDOWN(-2.9,0)', -2], ['=TRUNC(8.9)', 8],
  ['=CEILING(2.1,1)', 3], ['=FLOOR(2.9,1)', 2], ['=SIGN(-5)', -1], ['=PRODUCT(C2:C3)', 50], ['=POWER(2,10)', 1024], ['=0^0', { error: '#NUM!' }], ['=ABS(-3)', 3],
  ['=MEDIAN(C2:C6)', 7], ['=LARGE(C2:C6,2)', 10], ['=SMALL(C2:C6,1)', 3], ['=MAX(C2:C6)', 20], ['=MIN(C2:C6)', 3], ['=AVERAGE(C2:C6)', 9], ['=COUNT(A1:D6)', 10], ['=COUNTA(A1:D6)', 24], ['=COUNTBLANK(A1:E1)', 1],
  ['=LN(1)', 0], ['=LOG10(1000)', 3], ['=LOG(8,2)', 3], ['=EXP(0)', 1], ['=AND(TRUE,C2>5)', true], ['=OR(FALSE,C2>50)', false], ['=XOR(TRUE,TRUE)', false], ['=NOT(FALSE)', true],
  ['=ROWS(A2:D6)', 5], ['=COLUMNS(A2:D6)', 4], ['=LEN(A2:A3)&""', { unsupported: 'FORMULA_RUNTIME_UNSUPPORTED' }],
];

for (const [formula, expected] of EXCEL_RESULTS) {
  test(`compatibilité Excel : ${formula}`, () => {
    const r = run(formula);
    if (expected && typeof expected === 'object' && 'unsupported' in expected) { assert.equal(r.unsupported?.code, expected.unsupported); return; }
    assert.equal(r.unsupported, undefined, r.unsupported?.message);
    if (expected && typeof expected === 'object') { assert.equal(r.error, expected.error); return; }
    assert.equal(r.error, null);
    assert.equal(r.value, expected);
  });
}

test('une fonction scalaire appliquée à une plage est évaluée cellule par cellule dans SUMPRODUCT', () => {
  assert.equal(run('=SUMPRODUCT(LEN(A2:A6))').value, 5 + 6 + 5 + 6 + 6);
  assert.equal(run('=SUMPRODUCT(ABS(C2:C3-8))').value, 2 + 3);
});

test('les formules sont recalculées après modification d’une cellule, y compris en chaîne et entre feuilles', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-conf-'));
  const file = path.join(dir, 'p.berkios.json');
  const sheets = workbook();
  sheets[0].cells.F1 = cell({ value: null, formula: '=SUMIF(A2:A6,"Stylo",C2:C6)' });
  sheets[0].cells.F2 = cell({ value: null, formula: '=F1*2' });
  sheets[3].cells.B1 = cell({ value: null, formula: '=Ventes!F2+Taux_TVA' });
  fs.writeFileSync(file, JSON.stringify({ excelWorkbook: { sheets, definedNames: NAMES } }));
  const project = loadBerkiosProject(file);
  assert.equal(readCell(project, 'Ventes', 'F1'), 30);
  assert.equal(readCell(project, 'Ventes', 'F2'), 60);
  assert.equal(readCell(project, 'Mon Classeur', 'B1'), 60.2);
  writeCell(project, 'Ventes', 'C2', 100);
  assert.equal(readCell(project, 'Ventes', 'F1'), 120);
  assert.equal(readCell(project, 'Ventes', 'F2'), 240);
  assert.equal(readCell(project, 'Mon Classeur', 'B1'), 240.2);
  writeCell(project, 'Ventes', 'G1', '=IFERROR(VLOOKUP("Zzz",A2:D6,4,FALSE),"absent")');
  assert.equal(readCell(project, 'Ventes', 'G1'), 'absent');
  writeCell(project, 'Ventes', 'A4', 'Zzz');
  assert.equal(readCell(project, 'Ventes', 'F1'), 100);
  assert.equal(readCell(project, 'Ventes', 'G1'), 1.5);
});

test('une valeur d’erreur Excel est stockée comme résultat et se propage aux dépendants', () => {
  const sheets = [{ name: 'S', cells: { A1: cell({ value: null, formula: '=1/0' }), A2: cell({ value: null, formula: '=A1+1' }), A3: cell({ value: null, formula: '=IFERROR(A2,"ok")' }) } }];
  assert.deepEqual(recalculateWorkbook(sheets), []);
  assert.equal(sheets[0].cells.A1.value.calculatedValue, '#DIV/0!');
  assert.equal(sheets[0].cells.A1.value.calculationError, '#DIV/0!');
  assert.equal(sheets[0].cells.A2.value.calculatedValue, '#DIV/0!');
  assert.equal(sheets[0].cells.A3.value.calculatedValue, 'ok');
  assert.equal(sheets[0].cells.A3.value.calculationError, undefined);
});

test('les références circulaires sont détectées, jamais « résolues » par approximation', () => {
  const sheets = [{ name: 'S', cells: {
    A1: cell({ value: 7, formula: '=B1+1' }), B1: cell({ value: 7, formula: '=A1+1' }),
    C1: cell({ value: 7, formula: '=A1+1' }), D1: cell({ value: 7, formula: '=D1' }), E1: cell({ value: null, formula: '=1+1' }),
  } }];
  const diagnostics = recalculateWorkbook(sheets);
  const byCell = Object.fromEntries(diagnostics.map(d => [d.cell, d.code]));
  assert.equal(byCell.A1, 'FORMULA_CIRCULAR_REFERENCE');
  assert.equal(byCell.B1, 'FORMULA_CIRCULAR_REFERENCE');
  assert.equal(byCell.D1, 'FORMULA_CIRCULAR_REFERENCE');
  assert.equal(byCell.C1, 'FORMULA_RUNTIME_DEPENDENCY');
  assert.equal(sheets[0].cells.C1.value.calculationStatus, 'needs_review');
  assert.equal(sheets[0].cells.E1.value.calculatedValue, 2);
});

test('de très longues chaînes de dépendances ne saturent pas la pile', () => {
  const n = 20000, cells = { A1: cell(1) };
  for (let i = 2; i <= n; i++) cells[`A${i}`] = cell({ value: null, formula: `=A${i - 1}+1` });
  const down = [{ name: 'S', cells }];
  assert.equal(recalculateWorkbook(down).length, 0);
  assert.equal(down[0].cells[`A${n}`].value.calculatedValue, n);
  const up = {}; // dépendances « à l'envers » : A1 dépend de A2, A2 de A3…
  for (let i = 1; i < n; i++) up[`A${i}`] = cell({ value: null, formula: `=A${i + 1}+1` });
  up[`A${n}`] = cell(1);
  const reverse = [{ name: 'S', cells: up }];
  assert.equal(recalculateWorkbook(reverse).length, 0);
  assert.equal(reverse[0].cells.A1.value.calculatedValue, n);
});

test('les fonctions non exécutables sont signalées, la valeur Excel importée n’est pas écrasée', () => {
  const sheets = [{ name: 'S', cells: { A1: cell(1), A2: cell({ value: 99, formula: '=FILTER(A1:A1,A1:A1>0)' }), A3: cell({ value: 5, formula: '=A2+1' }), A4: cell({ value: 5, formula: '=INDIRECT("A1")' }), A5: cell({ value: 3, formula: '=A1:A1+A1:A1+1' }) } }];
  const diagnostics = recalculateWorkbook(sheets);
  const byCell = Object.fromEntries(diagnostics.map(d => [d.cell, d]));
  assert.equal(byCell.A2.code, 'FORMULA_RUNTIME_UNSUPPORTED');
  assert.equal(sheets[0].cells.A2.value.calculationDiagnostic.reason, 'known-not-executable');
  assert.equal(byCell.A3, undefined, 'la valeur Excel importée de A2 (99) alimente A3');
  assert.equal(sheets[0].cells.A3.value.calculatedValue, 100);
  assert.equal(sheets[0].cells.A4.value.calculationDiagnostic.function, 'INDIRECT');
  assert.equal(sheets[0].cells.A2.value.calculationStatus, 'needs_review');
  assert.equal(sheets[0].cells.A2.value.value, 99);
  assert.equal(sheets[0].cells.A5.value.calculatedValue, 3, 'une plage d’une cellule se réduit à sa valeur');
});

test('un nombre d’arguments invalide ou une syntaxe invalide mettent la cellule en revue', () => {
  const sheets = [{ name: 'S', cells: { A1: cell({ value: null, formula: '=IF(1)' }), A2: cell({ value: null, formula: '=1+' }), A3: cell({ value: null, formula: '=SUM(1,2' }), A4: cell({ value: null, formula: '=Table1[Col]' }) } }];
  const codes = Object.fromEntries(recalculateWorkbook(sheets).map(d => [d.cell, d.code]));
  assert.deepEqual(codes, { A1: 'FORMULA_RUNTIME_ARGUMENTS', A2: 'FORMULA_RUNTIME_SYNTAX', A3: 'FORMULA_RUNTIME_SYNTAX', A4: 'FORMULA_RUNTIME_SYNTAX' });
});

test('evaluateFormula ne modifie pas le classeur', () => {
  const sheets = workbook();
  sheets[0].cells.F1 = cell({ value: null, formula: '=SUM(C2:C6)' });
  const before = JSON.stringify(sheets);
  assert.equal(evaluateFormula('=F1+1', sheets, { sheet: 'Ventes' }).value, 46);
  assert.equal(JSON.stringify(sheets), before);
});

/* ------------------------------------------------------------------ cohérence compilateur / traducteur / moteur */
const PRIORITY_FUNCTIONS = [
  'SUMIF', 'SUMIFS', 'COUNTIF', 'COUNTIFS', 'VLOOKUP', 'XLOOKUP', 'INDEX', 'MATCH', 'CONCATENATE', 'LEFT', 'RIGHT', 'MID', 'LEN', 'MOD', 'INT', 'SUBTOTAL', // priorité 1
  'TODAY', 'NOW', 'DATE', 'YEAR', 'MONTH', 'DAY', 'TRIM', 'UPPER', 'LOWER', 'IFNA', 'IFERROR', // priorité 2
];
test('toutes les fonctions des priorités 1 et 2 sont exécutables ET traduites', () => {
  for (const name of PRIORITY_FUNCTIONS) {
    assert.ok(getFunction(name), `${name} absente du registre`);
    assert.ok(supportedExcelFunctions.includes(name), `${name} absente de la liste du traducteur`);
    assert.ok(formulaCapabilities().functions.includes(name), `${name} absente des capacités du moteur`);
  }
});

test('traducteur, moteur et catalogue exposent exactement les mêmes fonctions', () => {
  const registry = executableFunctionNames();
  assert.deepEqual(supportedExcelFunctions, registry);
  assert.deepEqual(formulaCapabilities().functions, registry);
  assert.deepEqual(functionCatalog().map(f => f.excel), registry);
  assert.ok(registry.length >= 90);
});

test('chaque fonction du registre a un nom BERKIOS unique, une catégorie et une arité cohérente', () => {
  const frNames = new Set();
  for (const f of functionCatalog()) {
    assert.match(f.fr, /^[a-z][a-z0-9_]*$/, `${f.excel} : nom BERKIOS invalide`);
    assert.ok(!frNames.has(f.fr), `nom BERKIOS en double : ${f.fr}`);
    frNames.add(f.fr);
    assert.ok(f.category && f.doc, `${f.excel} : catégorie ou description manquante`);
    assert.ok(f.min >= 0 && f.max >= f.min, `${f.excel} : arité incohérente`);
  }
});

test('aucune fonction « reconnue » par le traducteur n’est non exécutable, et inversement', () => {
  for (const name of executableFunctionNames()) {
    const spec = getFunction(name);
    const args = Array.from({ length: Math.max(1, spec.min) }, () => '1').join(',');
    const t = translateFormula(`=${name}(${args})`);
    assert.equal(t.diagnostics.some(d => d.code === 'FORMULA_FUNCTION_UNSUPPORTED'), false, `${name} reconnue par le registre mais signalée par le traducteur`);
    assert.ok(t.berkios.startsWith(`${spec.fr}(`), `${name} : traduction attendue ${spec.fr}(…) obtenue ${t.berkios}`);
    const r = evaluateFormula(`=${name}(${args})`, workbook(), { sheet: 'Ventes', now: NOW });
    assert.ok(!(r.unsupported && r.unsupported.reason !== 'text-format' && r.unsupported.code === 'FORMULA_RUNTIME_UNSUPPORTED'), `${name} traduite mais non exécutée`);
  }
  for (const [name] of KNOWN_UNSUPPORTED) {
    assert.equal(getFunction(name), undefined, `${name} ne peut être à la fois exécutable et déclarée non exécutable`);
    const t = translateFormula(`=${name}(A1)`);
    assert.equal(t.executable, false);
    assert.equal(t.diagnostics[0].reason, 'known-not-executable');
    assert.equal(evaluateFormula(`=${name}(A1)`, workbook(), { sheet: 'Ventes' }).unsupported?.code, 'FORMULA_RUNTIME_UNSUPPORTED');
  }
});

test('le champ executable du traducteur prédit exactement ce que le moteur sait calculer', () => {
  for (const [formula] of EXCEL_RESULTS) {
    const t = translateFormula(formula);
    const r = run(formula);
    const unsupported = Boolean(r.unsupported);
    const expectedUnsupported = EXCEL_RESULTS.find(([f]) => f === formula)[1]?.unsupported;
    if (!expectedUnsupported) assert.equal(t.executable, !unsupported, `${formula} : executable=${t.executable} mais unsupported=${unsupported}`);
  }
  assert.equal(translateFormula('=WEIRD(A1)').executable, false);
  assert.equal(translateFormula('=SUM(A1:A3)').executable, true);
  assert.equal(translateFormula('=SUM(A1:A3').executable, false);
});

test('le traducteur ne touche pas aux chaînes de texte', () => {
  assert.equal(translateFormula('=IF(A1="a=b;c&d",1,2)').berkios, 'si(A1=="a=b;c&d",1,2)');
  assert.equal(translateFormula('=IF(A1<>"x",1,2)').berkios, 'si(A1!="x",1,2)');
  assert.equal(translateFormula('=SUM(A1;A2)').berkios, 'somme(A1,A2)');
  assert.equal(translateFormula('=A1>=1').berkios, 'A1>=1');
});

test('le bilan d’import distingue formules calculées et formules à revoir', () => {
  const sheets = [{ name: 'S', cells: { A1: cell(1), A2: cell({ value: null, formula: '=SUM(A1,1)' }), A3: cell({ value: 9, formula: '=FILTER(A1:A1,A1:A1>0)', translated: translateFormula('=FILTER(A1:A1,A1:A1>0)') }) } }];
  recalculateWorkbook(sheets);
  assert.deepEqual(summarizeFormulaSupport(sheets), { total: 2, calculated: 1, needsReview: 1, unsupportedFunctions: ['FILTER'] });
});

test('FONCTIONS_EXCEL.md est généré depuis le registre et à jour', async () => {
  const { renderFunctionsDoc } = await import('../scripts/functions-doc.mjs');
  const onDisk = fs.readFileSync(new URL('../FONCTIONS_EXCEL.md', import.meta.url), 'utf8');
  assert.equal(onDisk, renderFunctionsDoc(), 'régénérez avec : node scripts/functions-doc.mjs --write');
});
