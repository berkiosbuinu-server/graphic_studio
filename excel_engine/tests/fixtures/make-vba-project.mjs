/**
 * Producteur de `vbaProject.bin` conforme à MS-OVBA / MS-CFB, réservé aux tests.
 * Aucun Excel n'est nécessaire : le compresseur et le flux `dir` suivent la spécification
 * (§2.4.1.3 compression, §2.3.4.2 flux `dir`, §2.3.1 flux `PROJECT`).
 */
import CFB from 'cfb';
import { copyTokenBitCount } from '../../src/vba-decompress.mjs';

const CHUNK = 4096;

/** Compression MS-OVBA (gloutonne). Un chunk incompressible est stocké brut, complété à 4096 octets. */
export function compressVba(input, { forceRaw = false } = {}) {
  const out = [0x01];
  for (let start = 0; start < input.length || (start === 0 && input.length === 0); start += CHUNK) {
    const chunk = input.subarray(start, Math.min(start + CHUNK, input.length));
    let body = forceRaw ? null : compressChunk(chunk);
    if (body && body.length > CHUNK - 2 + 0) body = null; // ne tient pas : stockage brut
    if (body) {
      const header = 0x8000 | 0x3000 | ((body.length + 2 - 3) & 0x0fff);
      out.push(header & 0xff, header >> 8, ...body);
    } else {
      const header = 0x3000 | ((CHUNK + 2 - 3) & 0x0fff);
      out.push(header & 0xff, header >> 8);
      for (let i = 0; i < CHUNK; i++) out.push(i < chunk.length ? chunk[i] : 0);
    }
    if (input.length === 0) break;
  }
  return Uint8Array.from(out);
}

function compressChunk(chunk) {
  const body = [];
  let pos = 0;
  while (pos < chunk.length) {
    const tokens = []; // { lit } | { copy: [offset, length] }
    for (let i = 0; i < 8 && pos < chunk.length; i++) {
      const bits = copyTokenBitCount(pos);
      const maxLength = (0xffff >> bits) + 3;
      let bestLen = 0, bestOffset = 0;
      for (let cand = pos - 1; cand >= 0 && pos - cand <= (1 << bits); cand--) {
        let len = 0;
        while (len < maxLength && pos + len < chunk.length && chunk[cand + len] === chunk[pos + len]) len++;
        if (len > bestLen) { bestLen = len; bestOffset = pos - cand; }
      }
      if (pos > 0 && bestLen >= 3) { tokens.push({ copy: [bestOffset, bestLen], bits }); pos += bestLen; }
      else { tokens.push({ lit: chunk[pos] }); pos++; }
    }
    let flags = 0;
    tokens.forEach((t, i) => { if (t.copy) flags |= 1 << i; });
    body.push(flags);
    for (const t of tokens) {
      if (t.copy) {
        const token = ((t.copy[0] - 1) << (16 - t.bits)) | (t.copy[1] - 3);
        body.push(token & 0xff, token >> 8);
      } else body.push(t.lit);
    }
  }
  return body;
}

const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const rec = (id, data = Buffer.alloc(0)) => Buffer.concat([u16(id), u32(data.length), data]);
const enc = (text, codepage) => (codepage === 1252 ? Buffer.from(text, 'latin1') : Buffer.from(text, 'utf8'));
/** Windows-1252 : les caractères hors latin1 courants (— ’ « » …) sont placés à leur point de code 0x80–0x9F. */
export function encodeCp1252(text) {
  const map = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
  return Buffer.from([...text].map(ch => (ch in map ? map[ch] : ch.charCodeAt(0) & 0xff)));
}

/**
 * @param {{ name?: string, codepage?: number, protectedProject?: boolean, performanceCache?: number,
 *           rawModules?: string[], withProjectStream?: boolean, omitStreams?: string[], corruptModules?: string[], storage?: string, lossyNames?: boolean, modules: Array<{ name: string, type: 'standard'|'class'|'document'|'form', source: string }> }} spec
 * @returns {Buffer} contenu de vbaProject.bin (conteneur CFB)
 */
export function buildVbaProjectBin(spec) {
  const codepage = spec.codepage ?? 1252;
  const projectName = spec.name || 'VBAProject';
  // Noms « ANSI » : Excel écrit « ? » pour les caractères hors page de code ; seuls les enregistrements UTF-16 restent fiables.
  const mbcs = name => Buffer.from(spec.lossyNames ? name.replace(/[^\x00-\x7f]/g, '?') : name, 'latin1');
  const encode = text => (codepage === 1252 ? encodeCp1252(text) : Buffer.from(text, 'utf8'));
  const cfb = CFB.utils.cfb_new();
  const prefix = spec.storage ? `/${spec.storage}` : ''; // '_VBA_PROJECT_CUR' pour imiter un .xls
  const add = (path, data) => CFB.utils.cfb_add(cfb, prefix + path, data);
  const dir = [
    rec(0x01, u32(1)), rec(0x4a, u32(2)), rec(0x02, u32(0x409)), rec(0x14, u32(0x409)), rec(0x03, u16(codepage)),
    rec(0x04, Buffer.from(projectName)),
    rec(0x05), rec(0x40), rec(0x06), rec(0x3d), rec(0x07, u32(0)), rec(0x08, u32(0)),
    Buffer.concat([u16(0x09), u32(4), u32(1), u16(0)]), // PROJECTVERSION : taille fixe 4 + 6 octets
    rec(0x0c), rec(0x3c),
  ];
  const libid = Buffer.from('*\\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\\Windows\\System32\\stdole2.tlb#OLE Automation');
  dir.push(rec(0x16, Buffer.from('stdole')), rec(0x3e, Buffer.from('stdole', 'utf16le')));
  dir.push(rec(0x0d, Buffer.concat([u32(libid.length), libid, u32(0), u16(0)])));
  dir.push(rec(0x0f, u16(spec.modules.length)), rec(0x13, u16(0xffff)));
  const projectLines = ['ID="{5B7A4D38-0000-4000-8000-000000000001}"'];
  for (const mod of spec.modules) {
    const cache = Buffer.alloc(spec.performanceCache ?? 24, 0xaa); // PerformanceCache fictif : doit être ignoré
    const raw = (spec.rawModules || []).includes(mod.name);
    const stream = Buffer.concat([cache, compressVba(encode(mod.source), { forceRaw: raw })]);
    const body = (spec.corruptModules || []).includes(mod.name) ? Buffer.concat([cache, Buffer.from([0x01, 0x00, 0x00, 0xff, 0xff])]) : stream; // chunk invalide
    if (!(spec.omitStreams || []).includes(mod.name)) add(`/VBA/${mod.name}`, body);
    dir.push(
      rec(0x19, mbcs(mod.name)), rec(0x47, Buffer.from(mod.name, 'utf16le')),
      rec(0x1a, mbcs(mod.name)), rec(0x32, Buffer.from(mod.name, 'utf16le')),
      rec(0x1c), rec(0x48), rec(0x31, u32(cache.length)), rec(0x1e, u32(0)), rec(0x2c, u16(0xffff)),
      rec(mod.type === 'standard' ? 0x21 : 0x22),
      ...(mod.private ? [rec(0x28)] : []), ...(mod.readOnly ? [rec(0x25)] : []),
      rec(0x2b),
    );
    if (mod.type === 'standard') projectLines.push(`Module=${mod.name}`);
    else if (mod.type === 'class') projectLines.push(`Class=${mod.name}`);
    else if (mod.type === 'document') projectLines.push(`Document=${mod.name}/&H00000000`);
    else if (mod.type === 'form') {
      projectLines.push(`BaseClass=${mod.name}`);
      add(`/${mod.name}/f`, Buffer.from([0, 1, 2, 3]));
      add(`/${mod.name}/o`, Buffer.from([0]));
    }
  }
  dir.push(rec(0x10));
  add('/VBA/dir', Buffer.from(compressVba(Buffer.concat(dir))));
  add('/VBA/_VBA_PROJECT', Buffer.from([0x61, 0xcc, 0xff, 0xff, 0x00, 0x00, 0x00]));
  projectLines.push(`Name="${projectName}"`, 'HelpContextID="0"', 'VersionCompatible32="393222000"');
  if (spec.protectedProject) projectLines.push('CMG="0A08C1E3D5E7D5E7D5E7D5E7"', 'DPB="1416F5E0A6E1A6E1A6"', 'GC="1E1CD2E6D6E8D6E829"');
  projectLines.push('', '[Host Extender Info]', '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000', '', '[Workspace]');
  for (const mod of spec.modules) projectLines.push(`${mod.name}=0, 0, 0, 0, C`);
  if (spec.withProjectStream !== false) add('/PROJECT', Buffer.from(projectLines.join('\r\n') + '\r\n', 'latin1'));
  add('/PROJECTwm', Buffer.concat(spec.modules.flatMap(m => [Buffer.from(m.name), Buffer.alloc(1), Buffer.from(m.name, 'utf16le'), Buffer.alloc(2)]).concat(Buffer.alloc(2))));
  return Buffer.from(CFB.write(cfb, { type: 'buffer' }));
}
