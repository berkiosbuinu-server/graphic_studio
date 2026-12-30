// Écrivain ZIP minimal (méthode « stored », sans compression, sans dépendance) pour exporter le dossier de projet.
const encoder = new TextEncoder();
let table: Uint32Array | null = null;
export function crc32(data: Uint8Array): number {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface PreparedEntry { name: Uint8Array; raw: Uint8Array; data: Uint8Array; method: 0 | 8; crc: number }
function checkPath(path: string): void {
  if (path.startsWith("/") || path.includes("\\") || path.split("/").includes("..")) throw new Error(`Chemin refusé dans l'archive : ${path}`);
}
function buildZip(entries: PreparedEntry[], date: Date): Uint8Array<ArrayBuffer> {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const chunks: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  const u16 = (v: number) => [v & 0xff, (v >>> 8) & 0xff];
  const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  for (const e of entries) {
    const common = [...u16(20), ...u16(0x0800), ...u16(e.method), ...u16(dosTime), ...u16(dosDate), ...u32(e.crc), ...u32(e.data.length), ...u32(e.raw.length), ...u16(e.name.length), ...u16(0)];
    const local = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...common, ...e.name]);
    chunks.push(local, e.data);
    central.push(new Uint8Array([0x50, 0x4b, 0x01, 0x02, ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...e.name]));
    offset += local.length + e.data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(centralSize), ...u32(offset), ...u16(0)]);
  const all = [...chunks, ...central, end];
  const out = new Uint8Array(new ArrayBuffer(all.reduce((n, c) => n + c.length, 0)));
  let at = 0; for (const c of all) { out.set(c, at); at += c.length; }
  return out;
}

/** Fichiers texte → archive ZIP (UTF-8), sans compression. Les chemins sont relatifs, sans « .. ». */
export function createZip(files: Record<string, string>, date = new Date()): Uint8Array<ArrayBuffer> {
  const entries: PreparedEntry[] = Object.entries(files).map(([path, text]) => {
    checkPath(path);
    const data = encoder.encode(text);
    return { name: encoder.encode(path), raw: data, data, method: 0 as const, crc: crc32(data) };
  });
  return buildZip(entries, date);
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Comme `createZip`, mais compresse (deflate) chaque fichier quand cela l'allège et que le navigateur/Node le permet.
 * Le JSON de projet se compresse bien dès que les fichiers contiennent de vrais composants ; les très petits fichiers gagnent peu.
 */
export async function createZipCompressed(files: Record<string, string>, date = new Date()): Promise<Uint8Array<ArrayBuffer>> {
  const canCompress = typeof CompressionStream === "function";
  const entries: PreparedEntry[] = [];
  for (const [path, text] of Object.entries(files)) {
    checkPath(path);
    const raw = encoder.encode(text), crc = crc32(raw);
    let data: Uint8Array = raw, method: 0 | 8 = 0;
    if (canCompress && raw.length > 64) {
      try { const packed = await deflateRaw(raw); if (packed.length < raw.length) { data = packed; method = 8; } } catch { /* repli : stocké */ }
    }
    entries.push({ name: encoder.encode(path), raw, data, method, crc });
  }
  return buildZip(entries, date);
}

export const ZIP_MAX_ENTRIES = 20000;
export const ZIP_MAX_BYTES = 256 * 1024 * 1024;
const decoder = new TextDecoder("utf-8");

async function inflateRaw(data: Uint8Array, expected: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader(); const parts: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.length; if (total > ZIP_MAX_BYTES || total > expected) { await reader.cancel(); throw new Error("Archive refusée : fichier décompressé trop grand."); }
    parts.push(value);
  }
  const out = new Uint8Array(total); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Lit une archive ZIP (méthodes stored et deflate) et rend ses fichiers texte. Refuse chemins dangereux, archives trop grandes et CRC faux. `accept` évite de décompresser les fichiers inutiles. */
export async function readZip(bytes: Uint8Array, options: { accept?: (path: string) => boolean } = {}): Promise<Record<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("Ce fichier n'est pas une archive ZIP valide.");
  const count = view.getUint16(end + 10, true); let at = view.getUint32(end + 16, true);
  if (count > ZIP_MAX_ENTRIES) throw new Error(`Archive refusée : plus de ${ZIP_MAX_ENTRIES} fichiers.`);
  const files: Record<string, string> = {}; let total = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new Error("Archive ZIP corrompue (répertoire central).");
    const method = view.getUint16(at + 10, true), crc = view.getUint32(at + 16, true), csize = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true), extraLen = view.getUint16(at + 30, true), commentLen = view.getUint16(at + 32, true), local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    if (name.startsWith("/") || name.includes("\\") || name.split("/").includes("..")) throw new Error(`Chemin refusé dans l'archive : ${name}`);
    if (options.accept && !options.accept(name)) continue; // fichier ignoré : ni lu ni décompressé
    total += size; if (total > ZIP_MAX_BYTES) throw new Error("Archive refusée : contenu trop volumineux.");
    if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new Error(`Archive ZIP corrompue (${name}).`);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw;
    else if (method === 8) data = await inflateRaw(raw, size);
    else throw new Error(`Méthode de compression non prise en charge (${method}) : ${name}`);
    if (crc32(data) !== crc) throw new Error(`Somme de contrôle incorrecte : ${name}`);
    files[name] = decoder.decode(data);
  }
  return files;
}
