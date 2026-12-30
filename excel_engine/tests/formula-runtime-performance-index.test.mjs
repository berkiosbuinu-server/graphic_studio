import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormula } from '../src/formula-runtime.mjs';
const sheet = cells => ({ name: 'Données', cells });
const cell = value => ({ type: typeof value === 'number' ? 'n' : 's', value });
test('SUMIF index exact', () => { const s=sheet({A1:cell('P1'),B1:cell(10),A2:cell('P2'),B2:cell(20),A3:cell('P1'),B3:cell(30)}); assert.equal(evaluateFormula('=SUMIF(A1:A3,"P1",B1:B3)',s),40); });
test('COUNTIF index exact', () => { const s=sheet({A1:cell('P1'),A2:cell('P2'),A3:cell('P1')}); assert.equal(evaluateFormula('=COUNTIF(A1:A3,"P1")',s),2); });
test('VLOOKUP exact index', () => { const s=sheet({A1:cell('P1'),B1:cell(10),A2:cell('P2'),B2:cell(20),A3:cell('P3'),B3:cell(30)}); assert.equal(evaluateFormula('=VLOOKUP("P2",A1:B3,2,FALSE)',s),20); });
test('COUNTIF wildcard fallback', () => { const s=sheet({A1:cell('Produit-1'),A2:cell('Produit-2'),A3:cell('Autre')}); assert.equal(evaluateFormula('=COUNTIF(A1:A3,"Produit-*")',s),2); });
