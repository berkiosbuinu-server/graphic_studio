import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeZip } from './fixtures/zip-writer.mjs';
import { parseXml, descendants, decodeXmlText } from '../src/xml-lite.mjs';
import { listZipEntries, readZipEntries } from '../src/zip-reader.mjs';
import { readOoxmlPackage, resolvePartTarget, parseAreaList, buildCoverage, coverageDiagnostics, ACTIVEX_CLASSES } from '../src/ooxml-reader.mjs';
import { convertWorkbook } from '../src/converter.mjs';

const FIXTURE = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'ooxml-rich.xlsm');
const rich = () => fs.readFileSync(FIXTURE);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-ooxml-'));

/* ------------------------------------------------------------ analyseur XML */
test('xml-lite : noms locaux, attributs qualifiés, entités, CDATA, commentaires', () => {
  const root = parseXml('<?xml version="1.0"?><a:x xmlns:a="u"><!-- c --><a:y k="1&amp;2" r:id="rId1"/><z>t&lt;&#233;<![CDATA[<raw>]]></z></a:x>');
  assert.equal(root.name, 'x'); assert.equal(root.prefix, 'a');
  const [y, z] = root.children;
  assert.equal(y.attrs.k, '1&2'); assert.equal(y.attrs['r:id'], 'rId1');
  assert.equal(z.text, 't<é<raw>');
  assert.equal(descendants(root, 'y').length, 1);
  assert.equal(decodeXmlText('&unknown; &#x41;'), '&unknown; A');
});
test('xml-lite : DOCTYPE/entités externes ignorés, balises mal fermées tolérées, profondeur bornée', () => {
  const evil = '<!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><x>&xxe;</x>';
  assert.equal(parseXml(evil).text, '&xxe;', 'l’entité externe n’est jamais résolue');
  assert.equal(parseXml('<a><b></a>').name, 'a');
  assert.throws(() => parseXml('<a>'.repeat(300)), /imbriqué/);
});

/* ------------------------------------------------------------------- ZIP */
test('zip-reader : liste sans décompresser, limite configurable, ZIP64 refusé explicitement', () => {
  const zip = writeZip({ 'a.xml': '<a/>', 'b/big.bin': 'x'.repeat(5000) });
  assert.deepEqual(listZipEntries(zip).map(e => [e.name, e.size]), [['a.xml', 4], ['b/big.bin', 5000]]);
  assert.throws(() => readZipEntries(zip, () => true, { maxEntryBytes: 100 }), /trop volumineuse/);
  assert.equal(readZipEntries(zip, n => n === 'a.xml').get('a.xml').toString(), '<a/>');
  const z64 = Buffer.from(zip); z64.writeUInt16LE(0xffff, z64.length - 22 + 10);
  assert.throws(() => listZipEntries(z64), /ZIP64/);
});

/* ------------------------------------------------------------ utilitaires */
test('resolvePartTarget : relatif, parent, absolu', () => {
  assert.equal(resolvePartTarget('xl/worksheets/sheet1.xml', '../drawings/drawing1.xml'), 'xl/drawings/drawing1.xml');
  assert.equal(resolvePartTarget('xl/workbook.xml', 'worksheets/sheet1.xml'), 'xl/worksheets/sheet1.xml');
  assert.equal(resolvePartTarget('xl/worksheets/sheet1.xml', '/xl/media/a.png'), 'xl/media/a.png');
  assert.equal(resolvePartTarget('', '/xl/workbook.xml'), 'xl/workbook.xml');
});
test('parseAreaList : zones multiples, feuilles à espaces/apostrophes, colonnes et lignes entières', () => {
  assert.deepEqual(parseAreaList("'Ma feuille'!$A$1:$F$40,Feuille2!$H$1:$J$10"), [{ sheet: 'Ma feuille', range: 'A1:F40' }, { sheet: 'Feuille2', range: 'H1:J10' }]);
  assert.deepEqual(parseAreaList("'L''an'!$1:$2"), [{ sheet: "L'an", range: '1:2' }]);
  assert.deepEqual(parseAreaList('Data!$A:$B'), [{ sheet: 'Data', range: 'A:B' }]);
  assert.deepEqual(parseAreaList(''), []);
});

/* --------------------------------------------------- lecture d'un .xlsm réel */
test('readOoxmlPackage : totaux de la fixture riche', () => {
  const inv = readOoxmlPackage(rich());
  assert.equal(inv.macroEnabled, true);
  assert.deepEqual(inv.sheets.map(s => s.name), ['Ventes', 'Tableau de bord']);
  assert.deepEqual(inv.totals, {
    sheets: 2, charts: 1, chartObjects: 1, shapes: 3, groups: 1, pictures: 1, smartArt: 0, activeX: 1, formControls: 1,
    printAreas: 1, printTitles: 1, pageSetups: 1, conditionalFormatRules: 2, dataValidations: 1, sparklineGroups: 0,
    pivotTables: 0, tables: 1, oleObjects: 0, freezePanes: 1, media: 1,
  });
});
test('readOoxmlPackage : projet VBA binaire repéré, empreinte SHA-256 exacte', () => {
  const inv = readOoxmlPackage(rich());
  assert.equal(inv.vbaProject.part, 'xl/vbaProject.bin');
  const bytes = readZipEntries(rich(), n => n === 'xl/vbaProject.bin').get('xl/vbaProject.bin');
  assert.equal(inv.vbaProject.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
  assert.equal(inv.vbaProject.bytes, bytes.length);
  assert.equal(inv.vbaProject.signed, false);
});
test('readOoxmlPackage : graphique (type, titre, séries et références)', () => {
  const [chart] = readOoxmlPackage(rich()).sheets[0].charts;
  assert.deepEqual(chart.types, ['barChart']);
  assert.equal(chart.title, 'Ventes par mois');
  assert.equal(chart.seriesCount, 1);
  assert.equal(chart.series[0].values, "'Ventes'!$C$2:$C$5");
  assert.equal(chart.series[0].categories, "'Ventes'!$A$2:$A$5");
});
test('readOoxmlPackage : dessins — ancrages, formes, groupes imbriqués, image liée à son média', () => {
  const objects = readOoxmlPackage(rich()).sheets[0].objects;
  const byName = n => objects.find(o => o.name === n);
  assert.equal(byName('Chart 1').kind, 'chart');
  assert.deepEqual(byName('Chart 1').from, { col: 7, colOff: 0, row: 1, rowOff: 0 });
  const pic = objects.find(o => o.kind === 'picture');
  assert.equal(pic.media, 'xl/media/image1.png'); assert.ok(pic.mediaBytes > 0);
  const shape = byName('Rectangle arrondi 1');
  assert.equal(shape.preset, 'roundRect'); assert.equal(shape.text, 'Attention & contrôle'); assert.equal(shape.anchorType, 'twoCellAnchor');
  assert.deepEqual(shape.to, { col: 3, colOff: 0, row: 26, rowOff: 0 });
  const group = byName('Groupe 1');
  assert.equal(group.anchorType, 'oneCellAnchor'); assert.deepEqual(group.extent, { cx: 1200000, cy: 600000 });
  assert.deepEqual(group.members.map(m => [m.kind, m.name, m.group]), [['shape', 'Ovale 1', 'Groupe 1'], ['connector', 'Connecteur 1', 'Groupe 1']]);
  assert.deepEqual(group.members[0].from, group.from, 'les éléments d’un groupe héritent de l’ancrage du groupe');
});
test('readOoxmlPackage : ActiveX identifié par sa classe, contrôle de formulaire avec cellule liée', () => {
  const [sheet] = readOoxmlPackage(rich()).sheets;
  const [ax] = sheet.activeX;
  assert.equal(ax.name, 'BoutonExporter'); assert.equal(ax.className, 'CommandButton');
  assert.equal(ax.classId, '{D7053240-CE69-11CD-A777-00DD01143C57}');
  assert.equal(ax.binary, 'xl/activeX/activeX1.bin'); assert.ok(ax.binaryBytes > 0);
  const [fc] = sheet.formControls;
  assert.deepEqual([fc.name, fc.objectType, fc.linkedCell, fc.inputRange], ['ListeProduits', 'Drop', '$B$2', '$A$2:$A$5']);
  assert.equal(ACTIVEX_CLASSES['{8BD21D10-EC42-11CE-9E0D-00AA006002F3}'], 'TextBox');
});
test('readOoxmlPackage : zones d’impression, titres, mise en page, en-tête, marges', () => {
  const { print } = readOoxmlPackage(rich()).sheets[0];
  assert.deepEqual(print.areas, ['A1:F20']); assert.deepEqual(print.titles, ['1:1']);
  assert.equal(print.pageSetup.orientation, 'landscape'); assert.equal(print.pageSetup.paperSize, 9);
  assert.equal(print.pageSetup.fitToWidth, 1); assert.equal(print.pageSetup.fitToHeight, 0); assert.equal(print.fitToPage, true);
  assert.equal(print.margins.left, 0.5); assert.equal(print.headerFooter.oddHeader, '&CRapport');
});
test('readOoxmlPackage : volets figés, formats conditionnels, validation, tableau — la feuille sans objet reste vide', () => {
  const [ventes, bord] = readOoxmlPackage(rich()).sheets;
  assert.deepEqual(ventes.features.freezePanes, { xSplit: 0, ySplit: 1, topLeftCell: 'A2', state: 'frozen' });
  assert.deepEqual(ventes.features.conditionalFormatting, { ranges: 1, rules: 2 });
  assert.equal(ventes.features.dataValidations, 1);
  assert.deepEqual(ventes.features.tables.map(t => [t.name, t.ref]), [['TabVentes', 'A1:C5']]);
  assert.equal(bord.objects.length, 0); assert.deepEqual(bord.print.areas, []); assert.equal(bord.features.freezePanes, null);
});
test('readOoxmlPackage : refuse un ZIP qui n’est pas un package OOXML', () => {
  assert.throws(() => readOoxmlPackage(Buffer.from('pas un zip du tout, vraiment pas un zip du tout')), /ZIP invalide/);
  assert.throws(() => readOoxmlPackage(writeZip({ 'hello.txt': 'x' })), /Package OOXML invalide/);
});

/* ------------------------------------------------------------- couverture */
test('couverture : une ligne par famille détectée, diagnostics honnêtes, statuts évolutifs', () => {
  const inv = readOoxmlPackage(rich());
  const cov = buildCoverage(inv);
  assert.deepEqual(Object.keys(cov), ['vba', 'charts', 'shapes', 'pictures', 'activeX', 'formControls', 'printAreas', 'pageSetup', 'conditionalFormatting', 'dataValidations', 'freezePanes']);
  assert.equal(cov.shapes.found, 4);
  const codes = coverageDiagnostics(cov).map(d => d.code);
  assert.ok(codes.includes('OOXML_ACTIVEX_NOT_REPRODUCED') && codes.includes('OOXML_CHARTS_NOT_REPRODUCED'));
  const advanced = buildCoverage(inv, { charts: 'imported', pictures: 'rendered' });
  const left = coverageDiagnostics(advanced).map(d => d.family);
  assert.ok(!left.includes('charts') && !left.includes('pictures') && left.includes('shapes'));
});

/* ------------------------------------------------------------- convertisseur */
test('convertWorkbook : inventaire, couverture, diagnostics et archive d’origine conservée à côté du projet', () => {
  const dir = tmp(); const output = path.join(dir, 'rich.berkios.json');
  const { project } = convertWorkbook(FIXTURE, { output });
  assert.equal(project.excelPackage.inventory.totals.charts, 1);
  assert.equal(project.excelPackage.coverage.activeX.status, 'inventoried');
  assert.ok(project.excelImport.propertiesPreserved.includes('ooxml-inventory'));
  const diag = project.excelTranslation.diagnostics.map(d => d.code);
  for (const code of ['OOXML_CHARTS_NOT_REPRODUCED', 'OOXML_SHAPES_NOT_REPRODUCED', 'OOXML_ACTIVEX_NOT_REPRODUCED', 'OOXML_PRINT_AREAS_NOT_REPRODUCED', 'VBA_BINARY_PRESENT']) assert.ok(diag.includes(code), code);
  assert.equal(project.excelTranslation.requiresReview, true);
  const o = project.excelImport.original;
  assert.equal(o.storage, 'sidecar'); assert.equal(o.sidecarFile, 'rich.source.xlsm');
  assert.equal(o.sha256, crypto.createHash('sha256').update(rich()).digest('hex'));
  assert.ok(fs.readFileSync(path.join(dir, o.sidecarFile)).equals(rich()), 'copie octet pour octet');
  assert.equal(JSON.parse(fs.readFileSync(output, 'utf8')).excelImport.original.sha256, o.sha256);
});
test('convertWorkbook : modes de conservation « embed », « none » et lecture seule', () => {
  const dir = tmp();
  const embedded = convertWorkbook(FIXTURE, { output: path.join(dir, 'e.berkios.json'), preserveOriginal: 'embed' }).project.excelImport.original;
  assert.equal(embedded.storage, 'embedded-base64'); assert.ok(Buffer.from(embedded.contentBase64, 'base64').equals(rich()));
  const none = convertWorkbook(FIXTURE, { output: path.join(dir, 'n.berkios.json'), preserveOriginal: 'none' }).project.excelImport.original;
  assert.equal(none.storage, 'none'); assert.equal(fs.existsSync(path.join(dir, 'n.source.xlsm')), false);
  const dry = convertWorkbook(FIXTURE, { write: false }).project.excelImport.original;
  assert.equal(dry.storage, 'none', 'write:false n’écrit aucun fichier');
  const tooBig = convertWorkbook(FIXTURE, { write: false, preserveOriginal: 'embed', maxEmbeddedOriginalBytes: 10 });
  assert.equal(tooBig.project.excelImport.original.storage, 'none');
  assert.ok(tooBig.project.excelTranslation.diagnostics.some(d => d.code === 'ORIGINAL_TOO_LARGE_TO_EMBED'));
});
test('convertWorkbook : un classeur simple (sans objet) ne produit ni diagnostic OOXML ni copie', () => {
  const dir = tmp(); const simple = path.join(dir, 'simple.xlsx');
  fs.writeFileSync(simple, writeZip({
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Feuil1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>',
  }));
  const { project } = convertWorkbook(simple, { output: path.join(dir, 's.berkios.json') });
  assert.deepEqual(project.excelPackage.coverage, {});
  assert.equal(project.excelTranslation.diagnostics.filter(d => d.code.startsWith('OOXML_')).length, 0);
  assert.equal(project.excelImport.original.storage, 'none');
  assert.equal(fs.readdirSync(dir).filter(f => f.includes('.source.')).length, 0);
});
test('convertWorkbook : package illisible → diagnostic, pas d’échec de la conversion', () => {
  const dir = tmp(); const out = path.join(dir, 'x.berkios.json');
  const fakeXlsx = { readFile: () => ({ SheetNames: ['S'], Sheets: { S: { '!ref': 'A1:A1', A1: { t: 'n', v: 1 } } } }), utils: { encode_range: () => 'A1:A1' } };
  const src = path.join(dir, 'broken.xlsx'); fs.writeFileSync(src, 'ceci n’est pas un zip du tout, mais SheetJS (factice) accepte');
  const { project } = convertWorkbook(src, { output: out, xlsx: fakeXlsx });
  assert.ok(project.excelTranslation.diagnostics.some(d => d.code === 'OOXML_PACKAGE_UNREADABLE'));
  assert.equal(project.excelPackage, undefined);
});
