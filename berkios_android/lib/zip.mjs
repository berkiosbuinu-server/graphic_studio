// Lecture et écriture ZIP minimales (APK) : les entrées « stockées » sont alignées sur 4 octets.
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

export function readZip(buffer) {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("Archive ZIP illisible.");
  const entries = [];
  let at = buffer.readUInt32LE(end + 16);
  for (let n = buffer.readUInt16LE(end + 10); n > 0; n -= 1) {
    const method = buffer.readUInt16LE(at + 10), packed = buffer.readUInt32LE(at + 20), size = buffer.readUInt32LE(at + 24);
    const nameLength = buffer.readUInt16LE(at + 28), local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    entries.push({ name, method, crc: buffer.readUInt32LE(at + 16), size, data: buffer.subarray(start, start + packed) });
    at += 46 + nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  return entries;
}

export const content = (entry) => entry.method === 8 ? inflateRawSync(entry.data) : Buffer.from(entry.data);

export function makeEntry(name, bytes, { store = false } = {}) {
  const data = store ? bytes : deflateRawSync(bytes, { level: 9 });
  return { name, method: store ? 0 : 8, crc: crc32(bytes) >>> 0, size: bytes.length, data };
}

/** Renvoie les trois parties de l'archive (la signature APK s'insère entre les deux premières). */
export function writeZip(entries) {
  const files = [], central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const padding = entry.method === 0 ? (4 - ((offset + 30 + name.length) % 4)) % 4 : 0;
    const local = Buffer.alloc(30 + name.length + padding);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // noms en UTF-8
    local.writeUInt16LE(entry.method, 8);
    local.writeUInt16LE(0x21, 12); // date fixe : 1980-01-01
    local.writeUInt32LE(entry.crc, 14);
    local.writeUInt32LE(entry.data.length, 18);
    local.writeUInt32LE(entry.size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(padding, 28);
    name.copy(local, 30);
    const record = Buffer.alloc(46 + name.length);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    local.copy(record, 6, 4, 28); // mêmes champs que l'en-tête local, sans le remplissage
    record.writeUInt32LE(offset, 42);
    name.copy(record, 46);
    files.push(local, entry.data);
    central.push(record);
    offset += local.length + entry.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return { files: Buffer.concat(files), directory, end };
}
