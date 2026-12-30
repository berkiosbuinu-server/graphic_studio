/**
 * Paquet `.runapp` : zip (manifest.json, classeur d'origine, vba/*.bas|.cls|.frm) lu directement par `excelpro-runner`.
 * Aucun code n'est traduit : les sources VBA sont écrites telles qu'extraites du classeur.
 * Module pur (Node : zlib/fs uniquement).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

/** Écrit un zip (deflate) à partir de [{name, data:Buffer}]. */
export function zipEntries(entries) {
  const locals = []; const central = []; let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.from(data);
    const def = zlib.deflateRawSync(raw);
    const useDef = def.length < raw.length;
    const body = useDef ? def : raw; const method = useDef ? 8 : 0; const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const safe = n => String(n || 'Module').replace(/[^A-Za-z0-9_.-]/g, '_');

/**
 * Construit le paquet d'un projet issu de convertWorkbook.
 * @returns {{buffer:Buffer, manifest:object, files:string[]}}
 */
export function buildRunAppPackage(project, { projectDir = '.' } = {}) {
  const original = project.excelImport?.original || project.excelTranslation?.original;
  const orig = original || {};
  let book = null;
  if (orig.storage === 'embedded-base64' && orig.contentBase64) book = Buffer.from(orig.contentBase64, 'base64');
  else if (orig.storage === 'sidecar' && orig.sidecarFile) book = fs.readFileSync(path.resolve(projectDir, orig.sidecarFile));
  if (!book) throw new Error('Classeur d’origine absent du projet : impossible de construire le paquet RunApp (réimportez le fichier Excel).');
  const ext = path.extname(orig.fileName || '').toLowerCase() === '.xlsm' ? '.xlsm' : path.extname(orig.fileName || '.xlsx').toLowerCase() || '.xlsx';
  const bookName = `book${ext}`;
  const entries = [{ name: bookName, data: book }];
  const used = new Set();
  const forms = [];
  for (const m of project.excelTranslation?.macros || []) {
    if (typeof m.source !== 'string') continue;
    let file = safe(m.sourceFile || m.name || 'Module'); if (!/\.(bas|cls|frm)$/i.test(file)) file += '.bas';
    while (used.has(file.toLowerCase())) file = file.replace(/(\.\w+)$/, '_$1');
    used.add(file.toLowerCase());
    entries.push({ name: `vba/${file}`, data: Buffer.from(m.source, 'utf8') });
  }
  for (const iface of project.interfaces || []) if (iface.excelUserForm) forms.push(iface.excelUserForm);
  const manifest = {
    format: 'berkios.runapp', formatVersion: 1, title: project.name || 'Application', workbook: bookName,
    source_name: orig.fileName || bookName, sha256: orig.sha256 || null, forms,
  };
  entries.unshift({ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) });
  return { buffer: zipEntries(entries), manifest, files: entries.map(e => e.name) };
}

export function writeRunAppPackage(project, outFile, opts) {
  const r = buildRunAppPackage(project, opts);
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, r.buffer);
  return { ...r, outFile };
}
