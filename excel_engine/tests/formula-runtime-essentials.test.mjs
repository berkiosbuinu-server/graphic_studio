import test from 'node:test';
import assert from 'node:assert/strict';
import { recalculateWorkbook, recalculateSheet, evaluateFormula, supportedRuntimeFunctions } from '../src/formula-runtime.mjs';
import { supportedExcelFunctions } from '../src/formula-translator.mjs';

/** Construit des feuilles à partir de {Feuille: {A1: valeur | '=formule'}} (extras : rows, autoFilter). */
function book(spec, extras = {}) {
  return Object.entries(spec).map(([name, cells]) => ({
    name, ...(extras[name] || {}),
    cells: Object.fromEntries(Object.entries(cells).map(([a, v]) => [a,
      typeof v === 'string' && v.startsWith('=') ? { value: { value: null, formula: v }, type: 'n' } : { value: v, type: typeof v === 'number' ? 'n' : 's' }])),
  }));
}
function cellOf(sheets, a, sheetName = sheets[0].name) { return sheets.find((s) => s.name === sheetName).cells[a].value; }
/** Évalue une formule unique `F1` sur une feuille `S` de données et renvoie la valeur calculée. */
function calc(formula, data = {}) {
  const sheets = book({ S: { ...data, Z99: formula } });
  recalculateWorkbook(sheets);
  return cellOf(sheets, 'Z99').calculatedValue;
}
const FRUITS = { A1: 'pomme', A2: 'poire', A3: 'Pomme', A4: 'kiwi', A5: 'pomme', B1: 10, B2: 20, B3: 30, B4: 40, B5: 50, C1: 1, C2: 2, C3: 3, C4: 4, C5: 5 };
const KEYS = { A1: 1, A2: 2, A3: 3, A4: 5, B1: 'un', B2: 'deux', B3: 'trois', B4: 'cinq', C1: 10, C2: 20, C3: 30, C4: 50 };

/* ---------------------------------------------------------------- SUMIF / SUMIFS */
test('SUMIF : texte (insensible à la casse), opérateurs, jokers et plage de somme', () => {
  assert.equal(calc('=SUMIF(A1:A5,"pomme",B1:B5)', FRUITS), 90);
  assert.equal(calc('=SUMIF(B1:B5,">25")', FRUITS), 120);
  assert.equal(calc('=SUMIF(A1:A5,"p*",B1:B5)', FRUITS), 110);
  assert.equal(calc('=SUMIF(A1:A5,"=kiwi",B1:B5)', FRUITS), 40);
  assert.equal(calc('=SUMIF(B1:B5,"<>20")', FRUITS), 130);
  assert.equal(calc('=SUMIF(A1:A5,"?iwi",B1:B5)', FRUITS), 40);
  assert.equal(calc('=SUMIF(B1:B5,40)', FRUITS), 40);
});
test('SUMIF : la plage de somme est redimensionnée depuis sa première cellule', () => {
  assert.equal(calc('=SUMIF(A1:A3,"pomme",B1:B1)', FRUITS), 40);
});
test('SUMIFS : tous les critères doivent être satisfaits ; dimensions incohérentes → #VALUE!', () => {
  assert.equal(calc('=SUMIFS(C1:C5,A1:A5,"pomme",B1:B5,">15")', FRUITS), 8);
  assert.equal(calc('=SUMIFS(C1:C5,A1:A4,"pomme")', FRUITS), '#VALUE!');
});

/* -------------------------------------------------------- COUNTIF / COUNTIFS */
test('COUNTIF : texte, comparaisons, jokers, vide et non-vide', () => {
  assert.equal(calc('=COUNTIF(A1:A5,"pomme")', FRUITS), 3);
  assert.equal(calc('=COUNTIF(B1:B5,">=30")', FRUITS), 3);
  assert.equal(calc('=COUNTIF(A1:A5,"*i*")', FRUITS), 2);
  assert.equal(calc('=COUNTIF(B1:B5,20)', FRUITS), 1);
  assert.equal(calc('=COUNTIF(A1:A6,"")', FRUITS), 1);   // A6 est vide
  assert.equal(calc('=COUNTIF(A1:A6,"<>")', FRUITS), 5);
  assert.equal(calc('=COUNTIF(A1:A3,"5")', { A1: 5, A2: '5', A3: 'x' }), 2);   // nombre et texte numérique
  assert.equal(calc('=COUNTIF(A1:A3,">3")', { A1: 5, A2: '7', A3: 2 }), 1);     // le texte n'est pas compté en comparaison
});
test('COUNTIFS : ET de plusieurs critères', () => {
  assert.equal(calc('=COUNTIFS(A1:A5,"pomme",B1:B5,">15")', FRUITS), 2);
});

/* ------------------------------------------------------------------ VLOOKUP */
test('VLOOKUP : exact, approximatif, valeur par défaut approximative, erreurs', () => {
  assert.equal(calc('=VLOOKUP(3,A1:B4,2,FALSE)', KEYS), 'trois');
  assert.equal(calc('=VLOOKUP(4,A1:B4,2,FALSE)', KEYS), '#N/A');
  assert.equal(calc('=VLOOKUP(4,A1:B4,2,TRUE)', KEYS), 'trois');
  assert.equal(calc('=VLOOKUP(4,A1:B4,2)', KEYS), 'trois');
  assert.equal(calc('=VLOOKUP(0,A1:B4,2,TRUE)', KEYS), '#N/A');
  assert.equal(calc('=VLOOKUP(3,A1:B4,3,FALSE)', KEYS), '#REF!');
  assert.equal(calc('=VLOOKUP(3,A1:B4,0,FALSE)', KEYS), '#VALUE!');
  assert.equal(calc('=VLOOKUP("DEUX",B1:C4,2,0)', KEYS), 20);
  assert.equal(calc('=VLOOKUP("t*",B1:C4,2,FALSE)', KEYS), 30);
  assert.equal(calc('=IFERROR(VLOOKUP(9,A1:B4,2,FALSE),"absent")', KEYS), 'absent');
});

/* ------------------------------------------------------------------ XLOOKUP */
test('XLOOKUP : exact, valeur si absent, modes -1 / 1 / jokers, sens de recherche', () => {
  assert.equal(calc('=XLOOKUP(2,A1:A4,B1:B4)', KEYS), 'deux');
  assert.equal(calc('=XLOOKUP(4,A1:A4,B1:B4)', KEYS), '#N/A');
  assert.equal(calc('=XLOOKUP(4,A1:A4,B1:B4,"nd")', KEYS), 'nd');
  assert.equal(calc('=XLOOKUP(4,A1:A4,B1:B4,,-1)', KEYS), 'trois');
  assert.equal(calc('=XLOOKUP(4,A1:A4,B1:B4,,1)', KEYS), 'cinq');
  assert.equal(calc('=XLOOKUP("tr*",B1:B4,A1:A4,,2)', KEYS), 3);
  const dup = { A1: 1, A2: 2, A3: 2, A4: 3, B1: 'a', B2: 'b', B3: 'c', B4: 'd' };
  assert.equal(calc('=XLOOKUP(2,A1:A4,B1:B4)', dup), 'b');
  assert.equal(calc('=XLOOKUP(2,A1:A4,B1:B4,,0,-1)', dup), 'c');
});
test('XLOOKUP : recherche horizontale ; retour multi-cellules utilisable dans une fonction mais pas comme résultat', () => {
  const h = { A1: 'x', B1: 'y', C1: 'z', A2: 1, B2: 2, C2: 3 };
  assert.equal(calc('=XLOOKUP("y",A1:C1,A2:C2)', h), 2);
  assert.equal(calc('=SUM(XLOOKUP(2,A1:A4,B1:C4))', { A1: 1, A2: 2, A3: 3, A4: 4, B1: 1, B2: 10, B3: 3, B4: 4, C1: 1, C2: 5, C3: 3, C4: 4 }), 15);
  const sheets = book({ S: { ...KEYS, Z1: '=XLOOKUP(2,A1:A4,B1:C4)' } });
  const diags = recalculateWorkbook(sheets);
  assert.equal(diags[0].code, 'FORMULA_RUNTIME_UNSUPPORTED');
  assert.equal(cellOf(sheets, 'Z1').calculationStatus, 'needs_review');
});

/* ------------------------------------------------------------- INDEX / MATCH */
test('INDEX : cellule, vecteur, ligne/colonne entière, hors limites', () => {
  assert.equal(calc('=INDEX(A1:B4,3,2)', KEYS), 'trois');
  assert.equal(calc('=INDEX(A1:A4,4)', KEYS), 5);
  assert.equal(calc('=INDEX(A1:C1,3)', { A1: 'a', B1: 'b', C1: 'c' }), 'c');
  assert.equal(calc('=SUM(INDEX(A1:C4,0,3))', KEYS.C1 ? { ...KEYS, C1: 10 } : KEYS), 110);
  assert.equal(calc('=SUM(INDEX(A1:C4,2,0))', { A2: 2, B2: 'x', C2: 20 }), 22);
  assert.equal(calc('=INDEX(A1:B4,5,1)', KEYS), '#REF!');
  assert.equal(calc('=INDEX(A1:B4,-1,1)', KEYS), '#VALUE!');
});
test('MATCH : exact, croissant (≤), décroissant (≥), jokers, erreurs', () => {
  assert.equal(calc('=MATCH(3,A1:A4,0)', KEYS), 3);
  assert.equal(calc('=MATCH(4,A1:A4,1)', KEYS), 3);
  assert.equal(calc('=MATCH(4,A1:A4)', KEYS), 3);
  assert.equal(calc('=MATCH(4,A1:A4,0)', KEYS), '#N/A');
  assert.equal(calc('=MATCH(2,A1:A4,-1)', { A1: 5, A2: 4, A3: 3, A4: 1 }), 3);
  assert.equal(calc('=MATCH("deux",B1:B4,0)', KEYS), 2);
  assert.equal(calc('=MATCH("tr*",B1:B4,0)', KEYS), 3);
  assert.equal(calc('=MATCH(1,A1:B4,0)', KEYS), '#N/A');   // tableau 2D
});
test('INDEX + MATCH combinés', () => {
  assert.equal(calc('=INDEX(B1:B4,MATCH(3,A1:A4,0))', KEYS), 'trois');
  assert.equal(calc('=INDEX(C1:C4,MATCH("cinq",B1:B4,0))', KEYS), 50);
});

/* ------------------------------------------------------------------- texte */
test('CONCATENATE, LEFT, RIGHT, MID, LEN', () => {
  assert.equal(calc('=CONCATENATE("Total: ",12.5," ",A1,TRUE)', { A1: 'EUR' }), 'Total: 12.5 EURTRUE');
  assert.equal(calc('="a"&1&"b"'), 'a1b');
  assert.equal(calc('=LEFT("Bonjour",3)'), 'Bon');
  assert.equal(calc('=LEFT("abc")'), 'a');
  assert.equal(calc('=LEFT("abc",10)'), 'abc');
  assert.equal(calc('=LEFT("abc",-1)'), '#VALUE!');
  assert.equal(calc('=RIGHT("Bonjour",4)'), 'jour');
  assert.equal(calc('=RIGHT("abc",0)'), '');
  assert.equal(calc('=RIGHT("abc",10)'), 'abc');
  assert.equal(calc('=MID("Bonjour",2,3)'), 'onj');
  assert.equal(calc('=MID("abc",10,2)'), '');
  assert.equal(calc('=MID("abc",0,2)'), '#VALUE!');
  assert.equal(calc('=LEN("Bonjour")'), 7);
  assert.equal(calc('=LEN(12345)'), 5);
  assert.equal(calc('=LEN(A1)'), 0);   // cellule vide
});

/* -------------------------------------------------------------- maths : MOD, INT */
test('MOD (signe du diviseur), INT (vers −∞)', () => {
  assert.equal(calc('=MOD(10,3)'), 1);
  assert.equal(calc('=MOD(-3,2)'), 1);
  assert.equal(calc('=MOD(3,-2)'), -1);
  assert.equal(calc('=MOD(5.5,2)'), 1.5);
  assert.equal(calc('=MOD(5,0)'), '#DIV/0!');
  assert.equal(calc('=INT(8.9)'), 8);
  assert.equal(calc('=INT(-8.1)'), -9);
});

/* ---------------------------------------------------------------- SUBTOTAL */
test('SUBTOTAL : fonctions 1-11 et ignore les SUBTOTAL imbriqués', () => {
  const d = { A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, A6: '=SUBTOTAL(9,A1:A5)' };
  const run = (f) => calc(f, d);
  assert.equal(run('=SUBTOTAL(9,A1:A6)'), 15);   // A6 (sous-total) ignoré
  assert.equal(run('=SUBTOTAL(1,A1:A5)'), 3);
  assert.equal(run('=SUBTOTAL(2,A1:A5)'), 5);
  assert.equal(run('=SUBTOTAL(3,A1:A5)'), 5);
  assert.equal(run('=SUBTOTAL(4,A1:A5)'), 5);
  assert.equal(run('=SUBTOTAL(5,A1:A5)'), 1);
  assert.equal(run('=SUBTOTAL(6,A1:A5)'), 120);
  assert.equal(run('=SUBTOTAL(10,A1:A5)'), 2.5);
  assert.equal(run('=SUBTOTAL(11,A1:A5)'), 2);
  assert.equal(run('=SUBTOTAL(12,A1:A5)'), '#VALUE!');
});
test('SUBTOTAL : lignes masquées manuellement (101-111) et lignes filtrées', () => {
  const data = { A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, B1: '=SUBTOTAL(9,A1:A5)', B2: '=SUBTOTAL(109,A1:A5)' };
  const manual = book({ S: data }, { S: { rows: [{ index: 2, hidden: true }] } });
  recalculateWorkbook(manual);
  assert.equal(cellOf(manual, 'B1').calculatedValue, 15);   // 9 : inclut les lignes masquées à la main
  assert.equal(cellOf(manual, 'B2').calculatedValue, 13);   // 109 : les exclut
  const filtered = book({ S: data }, { S: { rows: [{ index: 3, hidden: true }], autoFilter: 'A1:A5' } });
  recalculateWorkbook(filtered);
  assert.equal(cellOf(filtered, 'B1').calculatedValue, 12);  // ligne 3 masquée par le filtre : exclue partout
  assert.equal(cellOf(filtered, 'B2').calculatedValue, 12);
});

/* --------------------------------------------------- moteur : analyse & erreurs */
test('priorités d’opérateurs et composition de fonctions', () => {
  assert.equal(calc('=SUM(A1:A2)+SUM(A3:A4)', { A1: 1, A2: 2, A3: 3, A4: 4 }), 10);   // l'ancien moteur échouait ici
  assert.equal(calc('=-2^2'), 4);
  assert.equal(calc('=2^3^2'), 64);
  assert.equal(calc('=2+3*4'), 14);
  assert.equal(calc('=50%'), 0.5);
  assert.equal(calc('=LEN("ab")+MOD(7,4)*2'), 8);
  assert.equal(calc('=IF(A1>=3,"grand","petit")', { A1: 3 }), 'grand');
  assert.equal(calc('=1=1'), true);
  assert.equal(calc('="a"<"B"'), true);
  assert.equal(calc('=SUM(1;2;3)'), 6);
});
test('erreurs Excel : propagation, IFERROR, jamais Infinity', () => {
  assert.equal(calc('=1/0'), '#DIV/0!');
  assert.equal(calc('=IFERROR(1/0,"x")'), 'x');
  assert.equal(calc('=1/0+1'), '#DIV/0!');
  assert.equal(calc('="abc"+1'), '#VALUE!');
  assert.equal(calc('="5"+1'), 6);
  assert.equal(calc('=AVERAGE(A1:A2)'), '#DIV/0!');
  const sheets = book({ S: { Z1: '=1/0' } });
  recalculateWorkbook(sheets);
  assert.equal(cellOf(sheets, 'Z1').calculationError, '#DIV/0!');
  assert.equal(cellOf(sheets, 'Z1').calculationStatus, 'calculated');
});
test('ROUND demi-supérieur (loin de zéro) et chiffres négatifs', () => {
  assert.equal(calc('=ROUND(2.5,0)'), 3);
  assert.equal(calc('=ROUND(-2.5,0)'), -3);
  assert.equal(calc('=ROUND(1.005,2)'), 1.01);
  assert.equal(calc('=ROUND(1234,-2)'), 1200);
});
test('cellules vides : =A1 vaut 0, COUNTA ignore les vides, booléens non comptés par SUM sur plage', () => {
  assert.equal(calc('=A1'), 0);
  assert.equal(calc('=COUNTA(A1:A3)', { A2: 'x' }), 1);
  assert.equal(calc('=SUM(A1:A2)', { A1: true, A2: 4 }), 4);
});

/* ------------------------------------------- dépendances, feuilles, robustesse */
test('références inter-feuilles et dépendances croisées entre feuilles', () => {
  const sheets = book({
    'Feuil 1': { A1: 5, B1: "=Données!A1+1", C1: '=SUM(Données!A1:A2)' },
    Données: { A1: '=\'Feuil 1\'!A1*2', A2: 3 },
  });
  assert.deepEqual(recalculateWorkbook(sheets), []);
  assert.equal(cellOf(sheets, 'A1', 'Données').calculatedValue, 10);
  assert.equal(cellOf(sheets, 'B1', 'Feuil 1').calculatedValue, 11);
  assert.equal(cellOf(sheets, 'C1', 'Feuil 1').calculatedValue, 13);
  assert.equal(evaluateFormula('=Inconnue!A1', sheets[0], sheets), '#REF!');
});
test('référence circulaire : toutes les cellules du cycle sont signalées', () => {
  const sheets = book({ S: { A1: '=B1+1', B1: '=A1+1', C1: 1 } });
  const diags = recalculateWorkbook(sheets);
  assert.deepEqual(diags.map((d) => d.cell).sort(), ['A1', 'B1']);
  assert.ok(diags.every((d) => d.code === 'FORMULA_CIRCULAR_REFERENCE'));
});
test('longues chaînes de dépendances (haut→bas et bas→haut) sans débordement de pile', () => {
  const n = 5000, cells = { A1: 1, B5000: 1 };
  for (let i = 2; i <= n; i++) cells[`A${i}`] = `=A${i - 1}+1`;
  for (let i = 1; i < n; i++) cells[`B${i}`] = `=B${i + 1}+1`;
  const sheets = book({ S: cells });
  assert.deepEqual(recalculateWorkbook(sheets), []);
  assert.equal(cellOf(sheets, `A${n}`).calculatedValue, n);
  assert.equal(cellOf(sheets, 'B1').calculatedValue, n);
});
test('fonction non prise en charge : diagnostic, valeur Excel conservée et utilisée par les dépendants', () => {
  const sheets = book({ S: { A1: 3, B1: '=A1+1', C1: '=OFFSET(A1,1,0)', D1: '=C1+1' } });
  sheets[0].cells.C1.value.value = 7;   // valeur calculée par Excel à l'import
  const diags = recalculateWorkbook(sheets);
  assert.deepEqual(diags.map((d) => [d.cell, d.code]), [['C1', 'FORMULA_RUNTIME_UNSUPPORTED']]);
  assert.match(diags[0].message, /OFFSET/);
  assert.equal(cellOf(sheets, 'C1').calculationStatus, 'needs_review');
  assert.equal(cellOf(sheets, 'D1').calculatedValue, 8);
});
test('recalculateSheet conserve son contrat (diagnostics sans nom de feuille)', () => {
  const sheets = book({ S: { A1: 2, B1: '=A1*3', C1: '=NOPE(A1)' } });
  const diags = recalculateSheet(sheets[0]);
  assert.deepEqual(diags, [{ code: 'FORMULA_RUNTIME_UNSUPPORTED', cell: 'C1', message: diags[0].message }]);
  assert.equal(cellOf(sheets, 'B1').calculatedValue, 6);
});

/* ------------------------------------------------------ cohérence traducteur / moteur */
test('la Priorité 1 est complète : chaque fonction est traduite ET exécutée', () => {
  const priority1 = ['SUMIF', 'SUMIFS', 'COUNTIF', 'COUNTIFS', 'VLOOKUP', 'XLOOKUP', 'INDEX', 'MATCH', 'CONCATENATE', 'LEFT', 'RIGHT', 'MID', 'LEN', 'MOD', 'INT', 'SUBTOTAL'];
  for (const f of priority1) {
    assert.ok(supportedExcelFunctions.includes(f), `${f} absent du traducteur`);
    assert.ok(supportedRuntimeFunctions.includes(f), `${f} absent du moteur de recalcul`);
  }
});
