/**
 * Lecteur ZIP minimal (méthodes « stored » et « deflate »), sans dépendance.
 * Sert à lire quelques parties d'un .xlsx/.xlsm (liens externes) sans passer par SheetJS.
 * Les archives ZIP64 et chiffrées ne sont pas prises en charge.
 */
import zlib from 'node:zlib';

const EOCD_SIG = 0x06054b50, CEN_SIG = 0x02014b50, LOC_SIG = 0x04034b50;
const MAX_ENTRY_BYTES = 64 * 1024 * 1024; // protège contre les « zip bombs »

function findEocd(buffer) {
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 65535); i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) return i;
  }
  throw new Error('Archive ZIP invalide (fin de répertoire central introuvable).');
}

/** Liste les entrées (nom, taille décompressée, taille compressée) sans rien décompresser. */
export function listZipEntries(buffer) {
  const eocd = findEocd(buffer);
  const count = buffer.readUInt16LE(eocd + 10);
  let p = buffer.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error('Archive ZIP64 non prise en charge.');
  const list = [];
  for (let n = 0; n < count; n++) {
    if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== CEN_SIG) throw new Error('Archive ZIP invalide (répertoire central corrompu).');
    const nameLen = buffer.readUInt16LE(p + 28), extraLen = buffer.readUInt16LE(p + 30), commentLen = buffer.readUInt16LE(p + 32);
    const compressedSize = buffer.readUInt32LE(p + 20), size = buffer.readUInt32LE(p + 24);
    if (size === 0xffffffff || compressedSize === 0xffffffff) throw new Error('Archive ZIP64 non prise en charge.');
    const name = buffer.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!name.endsWith('/')) list.push({ name, size, compressedSize });
  }
  return list;
}

/**
 * Retourne une Map nom → Buffer pour les entrées dont le nom satisfait `filter`.
 * `options.maxEntryBytes` relève/abaisse la limite par entrée (images, objets OLE volumineux).
 */
export function readZipEntries(buffer, filter = () => true, options = {}) {
  const maxEntryBytes = Number.isFinite(options.maxEntryBytes) ? options.maxEntryBytes : MAX_ENTRY_BYTES;
  const out = new Map();
  const eocd = findEocd(buffer);
  const count = buffer.readUInt16LE(eocd + 10);
  let p = buffer.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error('Archive ZIP64 non prise en charge.');
  for (let n = 0; n < count; n++) {
    if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== CEN_SIG) throw new Error('Archive ZIP invalide (répertoire central corrompu).');
    const flags = buffer.readUInt16LE(p + 8), method = buffer.readUInt16LE(p + 10);
    const compSize = buffer.readUInt32LE(p + 20), size = buffer.readUInt32LE(p + 24);
    const nameLen = buffer.readUInt16LE(p + 28), extraLen = buffer.readUInt16LE(p + 30), commentLen = buffer.readUInt16LE(p + 32);
    const localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/') || !filter(name)) continue;
    if (flags & 1) throw new Error(`Entrée chiffrée non prise en charge : ${name}`);
    if (size === 0xffffffff || compSize === 0xffffffff) throw new Error(`Entrée ZIP64 non prise en charge : ${name}`);
    if (size > maxEntryBytes) throw new Error(`Entrée trop volumineuse : ${name}`);
    if (buffer.readUInt32LE(localOffset) !== LOC_SIG) throw new Error(`En-tête local invalide : ${name}`);
    const start = localOffset + 30 + buffer.readUInt16LE(localOffset + 26) + buffer.readUInt16LE(localOffset + 28);
    const raw = buffer.subarray(start, start + compSize);
    if (method === 0) out.set(name, Buffer.from(raw));
    else if (method === 8) out.set(name, zlib.inflateRawSync(raw, { maxOutputLength: maxEntryBytes }));
    else throw new Error(`Méthode de compression ZIP non prise en charge (${method}) : ${name}`);
  }
  return out;
}
