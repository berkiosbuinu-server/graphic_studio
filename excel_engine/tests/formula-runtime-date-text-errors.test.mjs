import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormula, recalculateWorkbook, supportedRuntimeFunctions } from '../src/formula-runtime.mjs';
import { translateFormula, supportedExcelFunctions } from '../src/formula-translator.mjs';

const sheet = { name: 'Feuil1', cells: {} };
const calc = (formula) => evaluateFormula(formula, sheet, [sheet]);

test('fonctions de texte', () => {
  assert.equal(calc('=TRIM("  Bonjour   le monde  ")'), 'Bonjour le monde');
  assert.equal(calc('=UPPER("Berkios")'), 'BERKIOS');
  assert.equal(calc('=LOWER("BERKIOS")'), 'berkios');
});
test('DATE, YEAR, MONTH et DAY utilisent les numéros de série Excel', () => {
  assert.equal(calc('=DATE(2024,2,29)'), 45351);
  assert.equal(calc('=YEAR(DATE(2024,2,29))'), 2024);
  assert.equal(calc('=MONTH(DATE(2024,2,29))'), 2);
  assert.equal(calc('=DAY(DATE(2024,2,29))'), 29);
});
test('fonctions de gestion des erreurs et IFNA', () => {
  assert.equal(calc('=IFNA(1/0,"secours")'), '#DIV/0!');
  assert.equal(calc('=IFNA(VLOOKUP(99,A1:A1,1,FALSE),"absent")'), 'absent');
  assert.equal(calc('=IFERROR(1/0,"secours")'), 'secours');
  assert.equal(calc('=ISERROR(1/0)'), true);
  assert.equal(calc('=ISNA(VLOOKUP(99,A1:A1,1,FALSE))'), true);
  assert.equal(calc('=ISERR(1/0)'), true);
});
test('TODAY et NOW retournent des numéros de série Excel valides', () => {
  const today = calc('=TODAY()'), now = calc('=NOW()');
  assert.equal(typeof today, 'number');
  assert.equal(Math.floor(now), today);
  assert.ok(now >= today && now < today + 1);
});
test('traducteur et runtime documentent le même ensemble de fonctions demandées', () => {
  for (const fn of ['TODAY','NOW','DATE','YEAR','MONTH','DAY','TRIM','UPPER','LOWER','IFNA','IFERROR','ISNA','ISERR','ISERROR']) {
    assert.ok(supportedRuntimeFunctions.includes(fn), `runtime: ${fn}`);
    assert.equal(translateFormula(`=${fn}(${fn === 'TODAY' || fn === 'NOW' ? '' : '1'})`).status, 'translated', `traducteur: ${fn}`);
  }
});

test('le traducteur ne reconnaît aucune fonction absente du runtime', () => {
  assert.deepEqual([...supportedExcelFunctions].sort(), [...supportedRuntimeFunctions].sort());
});

test('numéros de série 0 et 60 : particularités du système 1900 d’Excel', () => {
  assert.deepEqual([calc('=YEAR(0)'), calc('=MONTH(0)'), calc('=DAY(0)')], [1900, 1, 0]);
  assert.deepEqual([calc('=YEAR(60)'), calc('=MONTH(60)'), calc('=DAY(60)')], [1900, 2, 29]); // faux 29/02/1900
  assert.deepEqual([calc('=YEAR(59)'), calc('=MONTH(59)'), calc('=DAY(59)')], [1900, 2, 28]);
  assert.deepEqual([calc('=YEAR(61)'), calc('=MONTH(61)'), calc('=DAY(61)')], [1900, 3, 1]);
  assert.deepEqual([calc('=YEAR(1)'), calc('=MONTH(1)'), calc('=DAY(1)')], [1900, 1, 1]);
  assert.equal(calc('=YEAR(0.75)'), 1900);
  assert.equal(calc('=YEAR(-1)'), '#NUM!');
  assert.equal(calc('=DATE(1900,3,1)'), 61);
  assert.equal(calc('=DAY(DATE(2024,2,29))'), 29);
});
test('TEXT et WEEKDAY suivent les mêmes particularités de 1900', () => {
  assert.equal(calc('=TEXT(60,"dd/mm/yyyy")'), '29/02/1900');
  assert.equal(calc('=TEXT(0,"dd/mm/yyyy")'), '00/01/1900');
  assert.equal(calc('=TEXT(61,"dd/mm/yyyy")'), '01/03/1900');
  assert.equal(calc('=WEEKDAY(1)'), 1);   // Excel : le 01/01/1900 est un dimanche
  assert.equal(calc('=WEEKDAY(0)'), 7);
  assert.equal(calc('=WEEKDAY(60)'), 4);
  assert.equal(calc('=WEEKDAY(61)'), 5);  // 01/03/1900 réel : jeudi
  assert.equal(calc('=WEEKDAY(DATE(2024,2,29))'), 5); // jeudi
  assert.equal(calc('=WEEKDAY(DATE(2024,2,29),2)'), 4);
});
test('CHAR (Windows-1252) et TRIM ne supprime que l’espace ASCII', () => {
  assert.equal(calc('=CHAR(65)'), 'A');
  assert.equal(calc('=CHAR(32)'), ' ');
  assert.equal(calc('=CHAR(160)'), '\u00a0');
  assert.equal(calc('=CHAR(128)'), '€');
  assert.equal(calc('=CHAR(233)'), 'é');
  assert.equal(calc('=CHAR(0)'), '#VALUE!');
  assert.equal(calc('=CHAR(256)'), '#VALUE!');
  assert.equal(calc('=CHAR(1/0)'), '#DIV/0!');
  assert.equal(calc('=LEN(TRIM("a"&CHAR(160)&"b"))'), 3);          // l’espace insécable est conservé
  assert.equal(calc('=TRIM(CHAR(160)&"a")'), '\u00a0a');
  assert.equal(calc('=TRIM(" a"&CHAR(32)&CHAR(32)&"b ")'), 'a b');
});

test('cas limites : débordement de DATE, YEAR invalide, IFNA, ISERR, propagation par UPPER', () => {
  assert.equal(calc('=DATE(2024,14,1)'), calc('=DATE(2025,2,1)'));          // mois 14 → février 2025
  assert.equal(calc('=YEAR(DATE(2024,14,1))'), 2025);
  assert.equal(calc('=MONTH(DATE(2024,14,1))'), 2);
  assert.equal(calc('=DATE(2024,0,1)'), calc('=DATE(2023,12,1)'));          // mois 0 → décembre précédent
  assert.equal(calc('=YEAR("abc")'), '#VALUE!');
  assert.equal(calc('=IFNA(1/0,"x")'), '#DIV/0!');                           // IFNA ne capture que #N/A
  assert.equal(calc('=IFNA(NA(),"x")'), 'x');
  assert.equal(calc('=IFNA(5,"x")'), 5);
  assert.equal(calc('=ISERR(NA())'), false);                                 // #N/A n’est pas compté par ISERR
  assert.equal(calc('=ISERR(1/0)'), true);
  assert.equal(calc('=ISERROR(NA())'), true);
  assert.equal(calc('=UPPER(1/0)'), '#DIV/0!');
  assert.equal(calc('=LOWER(NA())'), '#N/A');
  assert.equal(calc('=TRIM(YEAR("abc"))'), '#VALUE!');
});
test('arguments invalides : erreur explicite à l’évaluation et diagnostic en recalcul de cellules', () => {
  assert.throws(() => calc('=TODAY(1)'), /TODAY : nombre d’arguments invalide \(1, attendu 0\)/);
  assert.throws(() => calc('=DATE(2024,2)'), /DATE : nombre d’arguments invalide \(2, attendu 3\)/);
  const cell = (value, formula) => ({ value: { value, formula, translated: { berkios: formula.slice(1) } }, type: 'n' });
  const sheets = [{ name: 'F', cells: { A1: cell(7, '=TODAY(1)'), A2: cell(9, '=DATE(2024,2)'), A3: cell(0, '=A1+1') } }];
  const diagnostics = recalculateWorkbook(sheets);
  assert.deepEqual(diagnostics.map(d => [d.cell, d.code]), [['A1', 'FORMULA_RUNTIME_ARGUMENTS'], ['A2', 'FORMULA_RUNTIME_ARGUMENTS'], ['A3', 'FORMULA_RUNTIME_DEPENDENCY']]);
  assert.match(diagnostics[0].message, /attendu 0/);
  for (const a of ['A1', 'A2', 'A3']) assert.equal(sheets[0].cells[a].value.calculationStatus, 'needs_review');
});
