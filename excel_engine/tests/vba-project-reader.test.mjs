import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import CFB from 'cfb';
import { readVbaProject, hasExecutableCode } from '../src/vba-project-reader.mjs';
import { readZipEntries } from '../src/zip-reader.mjs';
import { convertWorkbook } from '../src/converter.mjs';
import { buildVbaProjectBin } from './fixtures/make-vba-project.mjs';
import { writeZip } from './fixtures/zip-writer.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RICH = path.join(here, 'fixtures', 'ooxml-rich.xlsm');
const EXAMPLES = path.join(here, '..', '..', 'examples', 'excel', '1.2', 'vba');
const example = name => fs.readFileSync(path.join(EXAMPLES, name), 'utf8');
const lf = s => s.replace(/\r\n?/g, '\n');
const codes = r => r.diagnostics.map(d => d.code);

const MODULES = () => [
  { name: 'ModuleVentes', type: 'standard', source: example('ModuleVentes.bas') },
  { name: 'ThisWorkbook', type: 'document', source: example('ThisWorkbook.bas') },
  { name: 'FeuilVentes', type: 'document', source: example('WorksheetVentes.bas') },
  { name: 'Feuil2', type: 'document', source: 'Attribute VB_Name = "Feuil2"\r\nAttribute VB_Base = "0{00020820-0000-0000-C000-000000000046}"\r\nAttribute VB_Exposed = True\r\nOption Explicit\r\n' },
];

/** Classeur .xlsm complet (fixture riche) dont le vbaProject.bin est remplacé. */
function xlsmWith(binary, dir) {
  const entries = Object.fromEntries(readZipEntries(fs.readFileSync(RICH), () => true));
  entries['xl/vbaProject.bin'] = binary;
  const file = path.join(dir, 'vba.xlsm');
  fs.writeFileSync(file, writeZip(entries));
  return file;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-vba-'));

/* ------------------------------------------------------------------ lecteur */
test('lecteur : modules, types, noms de fichiers et contenu exact (accents, tiret cadratin, CRLF → LF)', () => {
  const r = readVbaProject(buildVbaProjectBin({ modules: MODULES() }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.modules.map(m => [m.name, m.kind, m.fileName]), [
    ['ModuleVentes', 'standard', 'ModuleVentes.bas'], ['ThisWorkbook', 'document', 'ThisWorkbook.cls'],
    ['FeuilVentes', 'document', 'FeuilVentes.cls'], ['Feuil2', 'document', 'Feuil2.cls'],
  ]);
  assert.equal(r.modules[1].source, lf(example('ThisWorkbook.bas')));
  assert.ok(r.modules[1].source.includes('—'), 'le tiret cadratin (0x97 en Windows-1252) est décodé');
  assert.ok(r.modules[0].source.includes('prête à être'));
  assert.equal(r.project.name, 'VBAProject');
  assert.equal(r.project.encoding, 'windows-1252');
  assert.deepEqual(r.project.references.map(x => x.name), ['stdole']);
  assert.deepEqual(r.diagnostics, []);
});

test('lecteur : le PerformanceCache (p-code) précédant TextOffset n’entre jamais dans la source', () => {
  for (const performanceCache of [0, 24, 700]) {
    const r = readVbaProject(buildVbaProjectBin({ performanceCache, modules: MODULES().slice(0, 1) }));
    assert.equal(r.modules[0].source, lf(example('ModuleVentes.bas')), `cache de ${performanceCache} octets`);
    assert.equal(r.modules[0].textOffset, performanceCache);
  }
});

test('lecteur : un module volumineux (plusieurs chunks) et un chunk stocké brut sont relus à l’identique', () => {
  const big = 'Attribute VB_Name = "Gros"\r\n' + Array.from({ length: 900 }, (_, i) => `Public Sub S${i}()\r\n    Range("A${i + 1}").Value = ${i}\r\nEnd Sub\r\n`).join('');
  const r = readVbaProject(buildVbaProjectBin({
    rawModules: ['Brut'],
    modules: [{ name: 'Gros', type: 'standard', source: big }, { name: 'Brut', type: 'standard', source: 'Attribute VB_Name = "Brut"\r\nPublic Sub A()\r\nEnd Sub\r\n' }],
  }));
  assert.ok(big.length > 3 * 4096);
  assert.equal(r.modules[0].source, lf(big));
  assert.equal(r.modules[1].source, 'Attribute VB_Name = "Brut"\nPublic Sub A()\nEnd Sub\n', 'les zéros de remplissage du chunk brut sont retirés');
});

test('lecteur : PROJECT distingue document / classe / formulaire ; le formulaire signale son designer non lu', () => {
  const r = readVbaProject(buildVbaProjectBin({ modules: [
    { name: 'Classe1', type: 'class', source: 'Attribute VB_Name = "Classe1"\r\n' },
    { name: 'frmClient', type: 'form', source: 'Attribute VB_Name = "frmClient"\r\nPrivate Sub cmdSave_Click()\r\nEnd Sub\r\n' },
    { name: 'ThisWorkbook', type: 'document', source: 'Attribute VB_Name = "ThisWorkbook"\r\n' },
  ] }));
  assert.deepEqual(r.modules.map(m => [m.name, m.kind, m.fileName]), [['Classe1', 'class', 'Classe1.cls'], ['frmClient', 'form', 'frmClient.frm'], ['ThisWorkbook', 'document', 'ThisWorkbook.cls']]);
  assert.equal(r.modules[1].designerPresent, true);
  assert.deepEqual(r.diagnostics.map(d => [d.code, d.module]), [['VBA_USERFORM_DESIGNER_PRESERVED', 'frmClient']]);
  assert.equal(r.modules[1].designerStreams.length, 2);
  assert.deepEqual(r.designers.map(item => item.path.split('/').at(-1)).sort(), ['f', 'o']);
});

test('lecteur : flux PROJECT absent → information, modules de type classe conservés', () => {
  const r = readVbaProject(buildVbaProjectBin({ withProjectStream: false, modules: MODULES() }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.modules.map(m => m.kind), ['standard', 'class', 'class', 'class']);
  assert.deepEqual(codes(r), ['VBA_PROJECT_STREAM_MISSING']);
});

test('lecteur : projet verrouillé (CMG/DPB/GC) → information, code tout de même extrait', () => {
  const r = readVbaProject(buildVbaProjectBin({ protectedProject: true, modules: MODULES().slice(0, 1) }));
  assert.equal(r.project.locked, true);
  assert.equal(r.modules[0].source, lf(example('ModuleVentes.bas')));
  assert.deepEqual(codes(r), ['VBA_PROJECT_LOCKED']);
});

test('lecteur : pages de code — UTF-8 lu tel quel, page inconnue signalée', () => {
  const src = 'Attribute VB_Name = "M"\r\nPublic Sub A()\r\n    MsgBox "Élève — ça"\r\nEnd Sub\r\n';
  const utf8 = readVbaProject(buildVbaProjectBin({ codepage: 65001, modules: [{ name: 'M', type: 'standard', source: src }] }));
  assert.equal(utf8.project.encoding, 'utf-8');
  assert.equal(utf8.modules[0].source, lf(src));
  const odd = readVbaProject(buildVbaProjectBin({ codepage: 437, modules: [{ name: 'M', type: 'standard', source: 'Attribute VB_Name = "M"\r\n' }] }));
  assert.equal(odd.ok, true);
  assert.ok(codes(odd).includes('VBA_CODEPAGE_UNSUPPORTED'));
});

test('lecteur : noms de modules non représentables en page de code → les enregistrements UTF-16 font foi', () => {
  const sources = { 'Модуль1': 'Attribute VB_Name = "x"\r\nPublic Sub A()\r\nEnd Sub\r\n', 'Été': 'Attribute VB_Name = "y"\r\nPublic Sub B()\r\nEnd Sub\r\n' };
  const r = readVbaProject(buildVbaProjectBin({ lossyNames: true, modules: Object.entries(sources).map(([name, source]) => ({ name, type: 'standard', source })) }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.modules.map(m => [m.name, m.fileName]), [['Модуль1', 'Модуль1.bas'], ['Été', 'Été.bas']]);
  assert.ok(r.modules[0].source.includes('Public Sub A()'));
  assert.deepEqual(r.diagnostics, []);
});

test('lecteur : dégradation par module — flux manquant ou corrompu, les autres modules restent extraits', () => {
  const r = readVbaProject(buildVbaProjectBin({ omitStreams: ['FeuilVentes'], corruptModules: ['Feuil2'], modules: MODULES() }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.modules.map(m => m.name), ['ModuleVentes', 'ThisWorkbook']);
  assert.deepEqual(r.diagnostics.map(d => [d.severity, d.code, d.module]), [
    ['warning', 'VBA_MODULE_STREAM_MISSING', 'FeuilVentes'], ['warning', 'VBA_MODULE_DECOMPRESS_FAILED', 'Feuil2'],
  ]);
});

test('lecteur : conteneur d’un .xls (VBA sous _VBA_PROJECT_CUR) reconnu par le chemin', () => {
  const r = readVbaProject(buildVbaProjectBin({ storage: '_VBA_PROJECT_CUR', modules: MODULES() }));
  assert.equal(r.ok, true);
  assert.equal(r.modules.length, 4);
  assert.equal(r.modules[0].source, lf(example('ModuleVentes.bas')));
});

test('lecteur : entrées invalides → échec propre avec diagnostic, jamais d’exception', () => {
  assert.deepEqual(codes(readVbaProject(Buffer.from('ceci n’est pas un conteneur CFB'))), ['VBA_PROJECT_NOT_CFB']);
  assert.deepEqual(codes(readVbaProject(Buffer.alloc(2048))), ['VBA_PROJECT_NOT_CFB']);
  assert.deepEqual(codes(readVbaProject('texte')), ['VBA_PROJECT_UNREADABLE']);
  const cfb = CFB.utils.cfb_new(); CFB.utils.cfb_add(cfb, '/Autre', Buffer.from('x'));
  assert.deepEqual(codes(readVbaProject(Buffer.from(CFB.write(cfb, { type: 'buffer' })))), ['VBA_DIR_STREAM_MISSING']);
  const fakeDir = CFB.utils.cfb_new(); CFB.utils.cfb_add(fakeDir, '/VBA/dir', Buffer.from([1, 2, 3]));
  const r = readVbaProject(Buffer.from(CFB.write(fakeDir, { type: 'buffer' })));
  assert.equal(r.ok, false);
  assert.deepEqual(codes(r), ['VBA_DIR_STREAM_INVALID']);
  const real = buildVbaProjectBin({ modules: MODULES() });
  for (const cut of [600, Math.floor(real.length / 2), real.length - 700]) assert.doesNotThrow(() => readVbaProject(real.subarray(0, cut)), `tronqué à ${cut} octets`);
});

test('hasExecutableCode : attributs, Option et commentaires seuls ne comptent pas', () => {
  assert.equal(hasExecutableCode('Attribute VB_Name = "S"\nOption Explicit\n\' note\nRem autre\n'), false);
  assert.equal(hasExecutableCode('Attribute VB_Name = "S"\nPublic Sub A()\nEnd Sub\n'), true);
  assert.equal(hasExecutableCode(''), false);
});

/* -------------------------------------------------------------- convertisseur */
test('convertWorkbook : les modules extraits de vbaProject.bin passent par le traducteur VBA existant', () => {
  const dir = tmp();
  const file = xlsmWith(buildVbaProjectBin({ modules: MODULES() }), dir);
  const { project } = convertWorkbook(file, { write: false });
  const macros = project.excelTranslation.macros;
  assert.deepEqual(macros.map(m => m.name), ['ModuleVentes.bas', 'ThisWorkbook.cls', 'FeuilVentes.cls'], 'Feuil2, sans code, n’est pas traduit');
  assert.ok(macros.every(m => m.origin === 'vbaProject.bin'));
  assert.deepEqual(macros.map(m => m.moduleKind), ['standard', 'document', 'document']);
  assert.deepEqual(project.events.map(e => [e.name, e.trigger, e.sourceFile, e.status]), [
    ['Workbook_Open', 'application.start', 'ThisWorkbook.cls', 'needs_review'],
    ['Worksheet_Change', 'sheet.change', 'FeuilVentes.cls', 'needs_review'],
  ]);
  assert.ok(project.procedures.some(p => p.name === 'EnregistrerVente' && p.sourceFile === 'ModuleVentes.bas'));
  const summary = project.excelImport.vbaProject;
  assert.equal(summary.translated, 3);
  assert.deepEqual(summary.modules.map(m => [m.name, m.hasCode]), [['ModuleVentes', true], ['ThisWorkbook', true], ['FeuilVentes', true], ['Feuil2', false]]);
  const diagCodes = project.excelTranslation.diagnostics.map(d => d.code);
  assert.ok(diagCodes.includes('VBA_MODULES_EXTRACTED'));
  assert.ok(!diagCodes.includes('VBA_BINARY_PRESENT'), 'le binaire n’est plus « à extraire »');
  assert.ok(!diagCodes.includes('VBA_NO_PROCEDURES'), 'un module de feuille vide ne produit aucun diagnostic');
  assert.equal(project.excelPackage.coverage.vba.status, 'imported');
});

test('convertWorkbook : un formulaire dont le designer n’est pas lu laisse la famille « vba » à inventoried', () => {
  const dir = tmp();
  const bin = buildVbaProjectBin({ modules: [...MODULES().slice(0, 1), { name: 'frmClient', type: 'form', source: 'Attribute VB_Name = "frmClient"\r\nPrivate Sub cmdSave_Click()\r\nEnd Sub\r\n' }] });
  const { project } = convertWorkbook(xlsmWith(bin, dir), { write: false });
  assert.equal(project.excelPackage.coverage.vba.status, 'inventoried');
  assert.equal(project.excelImport.vbaProject.complete, false);
  assert.ok(project.excelImport.original.reason.includes('vba'), 'l’archive d’origine reste conservée');
  assert.ok(project.events.some(e => e.name === 'cmdSave_Click'));
  assert.ok(project.excelImport.vbaProject.userFormDesignerAssets.length > 0, 'les flux du designer doivent rester intégrés au projet');
  assert.ok(project.excelImport.vbaProject.userFormDesignerAssets.every(asset => asset.contentBase64), 'les octets du designer sont préservés en Base64');
});

test('convertWorkbook : --vba explicite l’emporte sur le module homonyme extrait', () => {
  const dir = tmp();
  const explicit = path.join(dir, 'ModuleVentes.bas');
  fs.writeFileSync(explicit, 'Public Sub Autre()\n    MsgBox "fourni"\nEnd Sub\n');
  const { project } = convertWorkbook(xlsmWith(buildVbaProjectBin({ modules: MODULES() }), dir), { write: false, vbaSources: [explicit] });
  const macros = project.excelTranslation.macros;
  assert.deepEqual(macros.map(m => m.name), ['ModuleVentes.bas', 'ThisWorkbook.cls', 'FeuilVentes.cls']);
  assert.equal(macros[0].origin, undefined, 'le module explicite est celui qui est gardé');
  assert.ok(macros[0].procedures.some(p => p.name === 'Autre'));
  assert.ok(project.excelTranslation.diagnostics.some(d => d.code === 'VBA_MODULE_SUPERSEDED_BY_SOURCE' && d.module === 'ModuleVentes'));
});

test('convertWorkbook : extractVba:false conserve l’ancien comportement (binaire signalé)', () => {
  const dir = tmp();
  const { project } = convertWorkbook(xlsmWith(buildVbaProjectBin({ modules: MODULES() }), dir), { write: false, extractVba: false });
  const diagCodes = project.excelTranslation.diagnostics.map(d => d.code);
  assert.ok(diagCodes.includes('VBA_BINARY_PRESENT'));
  assert.deepEqual(project.excelTranslation.macros, []);
});

test('convertWorkbook : vbaProject.bin illisible → diagnostics VBA_*, VBA_BINARY_PRESENT, conversion non interrompue', () => {
  const { project } = convertWorkbook(RICH, { write: false }); // la fixture riche contient un flux dir factice
  const diagCodes = project.excelTranslation.diagnostics.map(d => d.code);
  assert.ok(diagCodes.includes('VBA_DIR_STREAM_INVALID'));
  assert.ok(diagCodes.includes('VBA_BINARY_PRESENT'));
  assert.equal(project.excelPackage.coverage.vba.status, 'inventoried');
  assert.ok(project.interfaces.length > 0);
});
