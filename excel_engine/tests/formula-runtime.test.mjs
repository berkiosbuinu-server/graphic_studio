import test from 'node:test';
import assert from 'node:assert/strict';
import { recalculateWorkbook } from '../src/formula-runtime.mjs';
const c = (value, formula) => ({ value: formula ? { value, formula, translated: { berkios: formula.slice(1) } } : value, type: 'n' });
test('recalcule les références et fonctions de base en chaîne', () => {
 const sheets=[{name:'Feuil1',cells:{A1:c(4),A2:c(6),A3:c(0,'=SUM(A1:A2)'),B1:c(0,'=A3*2'),B2:c(0,'=IF(B1>10, B1, 0)')}}];
 const diagnostics=recalculateWorkbook(sheets);
 assert.equal(diagnostics.length,0);
 assert.equal(sheets[0].cells.A3.value.calculatedValue,10);
 assert.equal(sheets[0].cells.B1.value.calculatedValue,20);
 assert.equal(sheets[0].cells.B2.value.calculatedValue,20);
});
test('marque les formules non supportées pour revue', () => {
 const sheets=[{name:'S',cells:{A1:c(0,'=OFFSET(A1,1,0)')}}];
 assert.equal(recalculateWorkbook(sheets)[0].code,'FORMULA_RUNTIME_UNSUPPORTED');
 assert.equal(sheets[0].cells.A1.value.calculationStatus,'needs_review');
});
