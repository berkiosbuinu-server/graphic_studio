import test from 'node:test';
import assert from 'node:assert/strict';
import { decompressVba, copyTokenBitCount, VbaDecompressError } from '../src/vba-decompress.mjs';
import { compressVba } from './fixtures/make-vba-project.mjs';

const text = bytes => Buffer.from(bytes).toString('latin1');
const bytesOf = s => Uint8Array.from(Buffer.from(s, 'latin1'));

test('MS-OVBA : nombre de bits d’offset selon la position dans le chunk (§2.4.1.3.19.1)', () => {
  assert.deepEqual([1, 3, 16].map(copyTokenBitCount), [4, 4, 4]);
  assert.deepEqual([17, 32, 33].map(copyTokenBitCount), [5, 5, 6]);
  assert.equal(copyTokenBitCount(4096), 12);
});

test('MS-OVBA : vecteur calculé à la main — 3 littéraux puis copie (décalage 3, longueur 9, chevauchante)', () => {
  // flags=0b00001000 ; jeton = ((3-1) << 12) | (9-3) = 0x2006 ; en-tête = 0x8000|0x3000|(8-3) = 0xB005
  const out = decompressVba(Uint8Array.from([0x01, 0x05, 0xb0, 0x08, 0x61, 0x62, 0x63, 0x06, 0x20]));
  assert.equal(text(out), 'abcabcabcabc');
});

test('MS-OVBA : chunk de littéraux uniquement', () => {
  const out = decompressVba(Uint8Array.from([0x01, 0x03, 0xb0, 0x00, 0x41, 0x42, 0x43]));
  assert.equal(text(out), 'ABC');
});

test('MS-OVBA : un flux réduit à la signature est vide', () => {
  assert.equal(decompressVba(Uint8Array.from([0x01])).length, 0);
});

test('MS-OVBA : aller-retour sur plusieurs chunks (offsets de 4 à 12 bits, répétitions et texte varié)', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const parts = [];
  for (let i = 0; i < 1500; i++) parts.push(rnd() < 0.5 ? 'Range("A' + i + '").Value = Range("B' + (i % 7) + '").Value\r\n' : 'x'.repeat(1 + Math.floor(rnd() * 30)) + '\r\n');
  const input = bytesOf(parts.join(''));
  assert.ok(input.length > 3 * 4096, 'au moins quatre chunks');
  const packed = compressVba(input);
  assert.ok(packed.length < input.length, 'la compression réduit réellement la taille');
  assert.deepEqual(decompressVba(packed), input);
});

test('MS-OVBA : un chunk incompressible est stocké brut (4096 octets) et se relit', () => {
  const input = bytesOf('Sub A()\r\nEnd Sub\r\n');
  const out = decompressVba(compressVba(input, { forceRaw: true }));
  assert.equal(out.length, 4096);
  assert.deepEqual(out.subarray(0, input.length), input);
  assert.ok(out.subarray(input.length).every(b => b === 0), 'le complément est fait de zéros');
});

test('MS-OVBA : flux malformés → erreur explicite, jamais de lecture hors limites', () => {
  const bad = (bytes, pattern) => assert.throws(() => decompressVba(Uint8Array.from(bytes)), e => e instanceof VbaDecompressError && pattern.test(e.message));
  bad([], /vide/);
  bad([0x02, 0x00], /Signature de compression/);
  bad([0x01, 0x05], /tronqué/);
  bad([0x01, 0x05, 0x10, 0, 0, 0, 0, 0], /Signature de chunk/); // bits 12-14 ≠ 0b011
  bad([0x01, 0x20, 0xb0, 0x00, 0x41], /tronqué/); // taille déclarée > flux
  bad([0x01, 0x02, 0xb0, 0x01, 0x00, 0x00], /sans donnée précédente/); // copie au tout début
});

test('MS-OVBA : jeton de copie dont le décalage dépasse les données déjà produites → erreur', () => {
  // 'ab' puis copie avec décalage 5 (jeton ((5-1)<<12)|0 = 0x4000)
  assert.throws(() => decompressVba(Uint8Array.from([0x01, 0x04, 0xb0, 0x04, 0x61, 0x62, 0x00, 0x40])), /hors du chunk/);
});

test('MS-OVBA : limite de sortie (protection contre les bombes de décompression)', () => {
  const raw = compressVba(new Uint8Array(4096 * 10), { forceRaw: true });
  assert.equal(decompressVba(raw, { maxOutputBytes: 4096 * 10 }).length, 4096 * 10);
  assert.throws(() => decompressVba(raw, { maxOutputBytes: 4096 * 3 }), /trop volumineux/);
  const copies = compressVba(bytesOf('a'.repeat(4000)));
  assert.throws(() => decompressVba(copies, { maxOutputBytes: 100 }), /trop volumineux/);
});
