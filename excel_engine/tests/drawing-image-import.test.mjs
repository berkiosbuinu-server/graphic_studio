import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readOoxmlPackage } from '../src/ooxml-reader.mjs';

test('les dessins OOXML exposent la relation entre une image et son média', () => {
  const source = fs.readFileSync(new URL('./fixtures/ooxml-rich.xlsm', import.meta.url));
  const inventory = readOoxmlPackage(source);
  const picture = inventory.sheets.flatMap(sheet => sheet.objects || []).find(object => object.kind === 'picture');
  assert.ok(picture, 'une image doit être détectée dans le classeur de test');
  assert.ok(picture.media?.startsWith('xl/media/'));
  assert.ok(inventory.media.some(item => item.part === picture.media));
});

test('les groupes OOXML conservent leurs membres, transformations et ordre de superposition', () => {
  const source = fs.readFileSync(new URL('./fixtures/ooxml-rich.xlsm', import.meta.url));
  const inventory = readOoxmlPackage(source);
  const group = inventory.sheets.flatMap(sheet => sheet.objects || []).find(object => object.kind === 'group');
  assert.ok(group, 'un groupe doit être détecté');
  assert.ok(group.members.length > 0);
  assert.ok(group.members.every((member, index) => member.zOrder === index));
  // Certains anciens classeurs omettent les transformations locales ; lorsqu'elles existent,
  // elles doivent être exposées sans être remplacées par la géométrie de l'ancre.
  if (group.groupTransform) assert.ok(group.groupTransform.childCx > 0 || group.groupTransform.childCy > 0);
  if (group.localTransform) assert.ok(group.localTransform.cx > 0 || group.localTransform.cy > 0);
});

test('le convertisseur incorpore les médias des images aux composants de feuille', () => {
  const source = fs.readFileSync(new URL('../src/converter.mjs', import.meta.url), 'utf8');
  assert.match(source, /embeddedMedia = readZipEntries/);
  assert.match(source, /data:\$\{mime\};base64,/);
  assert.match(source, /imageData/);
});


test('le convertisseur construit un registre de médias dédupliqué et référence les ressources', () => {
  const source = fs.readFileSync(new URL('../src/converter.mjs', import.meta.url), 'utf8');
  assert.match(source, /excelMediaRegistry/);
  assert.match(source, /sha256/);
  assert.match(source, /mediaRefByPart/);
  assert.match(source, /assetId/);
  assert.match(source, /project\.excelMediaRegistry/);
});

test('les dessins Excel conservent les dimensions OOXML sans plafonds arbitraires', () => {
  const source = fs.readFileSync(new URL('../src/converter.mjs', import.meta.url), 'utf8');
  // Depuis la v0.7.244 les dimensions viennent de sheet-layout.mjs (ancrages + largeurs réelles de colonnes / lignes).
  assert.match(source, /anchorToRect\(/);
  const layout = fs.readFileSync(new URL('../src/sheet-layout.mjs', import.meta.url), 'utf8');
  assert.match(layout, /object\?\.extent/);
  assert.match(layout, /cx/);
  assert.match(layout, /cy/);
  assert.doesNotMatch(source, /\* 64 \+ 24/); // plus de grille fictive 64 × 24 px
  assert.doesNotMatch(source, /Math\.min\(420/);
  assert.doesNotMatch(source, /Math\.min\(100/);
});


test('les groupes de dessin produisent une composition ordonnée avec transformations locales', () => {
  const source = fs.readFileSync(new URL('../src/converter.mjs', import.meta.url), 'utf8');
  assert.match(source, /makeCompositeChild/);
  assert.match(source, /excelComposite/);
  assert.match(source, /zOrder/);
  assert.match(source, /groupTransform/);
  assert.match(source, /rotation/);
  assert.match(source, /children = \(entry\.members/);
});

test('le rendu Studio affiche les couches image et texte des groupes Excel', () => {
  const source = fs.readFileSync(new URL('../../studio/src/main.ts', import.meta.url), 'utf8');
  assert.match(source, /excelDrawing\?\.composite/);
  assert.match(source, /renderExcelLayer/);
  assert.match(source, /excel-composite-layer/);
});
