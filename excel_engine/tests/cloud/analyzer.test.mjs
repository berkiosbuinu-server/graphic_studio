import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyzeExcelWorkbook } from '../../src/cloud/analyzer.mjs';

function fakeXlsx() {
  return {
    read() { return { SheetNames: ['Eleves', 'Synthese'], Sheets: {
      Eleves: { '!ref': 'A1:C3', A1:{v:'Matricule'}, B1:{v:'Nom'}, C1:{v:'Classe'}, A2:{v:'E001'}, B2:{v:'Awa'}, C2:{v:'3e'}, A3:{v:'E002'}, B3:{v:'Jean'}, C3:{v:'4e'} },
      Synthese: { '!ref':'A1:B2', A1:{v:'Total'}, B1:{v:'Valeur'}, B2:{f:'COUNTA(Eleves!A2:A3)',v:2} }
    }, Workbook:{ Sheets:[{name:'Eleves',Hidden:0},{name:'Synthese',Hidden:1}], Names:[{Name:'ListeEleves',Ref:'Eleves!$A$2:$C$3',Sheet:0}] } }; },
    utils: { decode_range(ref) { const [a,b]=ref.split(':'); const parse=s=>{const m=/([A-Z]+)(\d+)/.exec(s);let c=0;for(const x of m[1])c=c*26+x.charCodeAt(0)-64;return {r:+m[2]-1,c:c-1};};return {s:parse(a),e:parse(b)}; }, encode_cell({r,c}) { let n=c+1,s='';while(n){s=String.fromCharCode(65+(n-1)%26)+s;n=Math.floor((n-1)/26);}return `${s}${r+1}`; } }
  };
}

test('analyse feuilles, formule, nom défini et table candidate', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'berkios-cloud-'));
  const file=path.join(dir,'ecole.xlsx');fs.writeFileSync(file,'fake workbook');
  try {
    const report=analyzeExcelWorkbook(file,{xlsx:fakeXlsx()});
    assert.equal(report.workbook.sheetCount,2);
    assert.equal(report.tables.length,1);
    assert.equal(report.tables[0].name,'Eleves');
    assert.equal(report.tables[0].fields[0].primaryKeyCandidate,true);
    assert.equal(report.sheets[1].formulaCount,1);
    assert.equal(report.definedNames[0].name,'ListeEleves');
    assert.equal(report.readiness.status,'ready');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('refuse les formats non Excel', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'berkios-cloud-'));
  const file=path.join(dir,'data.csv');fs.writeFileSync(file,'a,b');
  try { assert.throws(()=>analyzeExcelWorkbook(file,{xlsx:fakeXlsx()}),/Format non pris en charge/); }
  finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('détecte une clé candidate sans nom conventionnel et recommande TEXT pour les identifiants numériques', () => {
  const xlsx = fakeXlsx();
  const baseRead = xlsx.read;
  xlsx.read = (...args) => {
    const book = baseRead(...args);
    book.SheetNames = ['Stock'];
    book.Sheets = { Stock: {
      '!ref': 'A1:C4', A1:{v:'ART'}, B1:{v:'Téléphone'}, C1:{v:'Quantité'},
      A2:{v:1001}, B2:{v:24381234}, C2:{v:5},
      A3:{v:1002}, B3:{v:24381235}, C3:{v:8},
      A4:{v:1003}, B4:{v:24381236}, C4:{v:2},
    }};
    book.Workbook = { Sheets:[{name:'Stock',Hidden:0}], Names:[{Name:'AncienNom',Ref:'#REF!'}] };
    return book;
  };
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'berkios-cloud-'));
  const file=path.join(dir,'stock.xlsx');fs.writeFileSync(file,'fake workbook');
  try {
    const report=analyzeExcelWorkbook(file,{xlsx});
    const fields=report.tables[0].fields;
    assert.equal(fields[0].primaryKeyCandidate,true);
    assert.equal(fields[0].primaryKeyConfidence,'high');
    assert.equal(fields[1].recommendedPostgresType,'TEXT');
    assert.equal(report.definedNames[0].broken,true);
    assert.equal(report.workbook.brokenDefinedNameCount,1);
    assert.ok(report.diagnostics.some(item=>item.code==='BROKEN_DEFINED_NAME'));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('inventorie les références de formules inter-feuilles', () => {
  const xlsx=fakeXlsx();
  const read=xlsx.read;
  xlsx.read=(...args)=>{
    const book=read(...args);
    book.Sheets.Synthese.B2.f="SUM('Eleves'!$A$2:$A$3)";
    return book;
  };
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'berkios-cloud-'));
  const file=path.join(dir,'formules.xlsx');fs.writeFileSync(file,'fake workbook');
  try {
    const report=analyzeExcelWorkbook(file,{xlsx});
    assert.deepEqual(report.formulaDependencyIndex[0].references,['Eleves!A2:A3']);
    assert.equal(report.workbook.formulaCount,1);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
