// Empaqueteur du format « BKSP v1 » (voir host/berkios-pack/src/lib.rs et docs/NATIVE_HOST.md).
// [ exécutable hôte ][ payload ][ pied de page 24 octets ] — lu par l'hôte natif à son démarrage.
import { crc32 } from "node:zlib";

export const PAYLOAD_MAGIC = Buffer.from("BKSP");
export const FOOTER_MAGIC = Buffer.from("BKSPEND1");
export const FOOTER_LEN = 24;
export const PACK_VERSION = 1;

/** Même règle que `clean_path` côté Rust : relatif, `/`, sans `..`, sans nul ni `\`. */
export function cleanPath(raw) {
  if (typeof raw !== "string" || !raw || raw.includes("\0") || raw.includes("\\") || raw.startsWith("/")) return null;
  const parts = [];
  for (const seg of raw.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") return null;
    parts.push(seg);
  }
  return parts.length ? parts.join("/") : null;
}

/** @param {{path:string, data:Buffer|Uint8Array|string}[]} entries */
export function buildPayload(entries) {
  const seen = new Set();
  const chunks = [];
  const head = Buffer.alloc(9);
  PAYLOAD_MAGIC.copy(head, 0); head[4] = PACK_VERSION; head.writeUInt32LE(entries.length, 5);
  chunks.push(head);
  for (const e of entries) {
    const p = cleanPath(e.path);
    if (!p || p !== e.path) throw new Error(`Chemin de ressource invalide : ${JSON.stringify(e.path)}`);
    if (seen.has(p)) throw new Error(`Ressource en double : ${p}`);
    seen.add(p);
    const name = Buffer.from(p, "utf8");
    if (name.length > 0xffff) throw new Error(`Chemin trop long : ${p}`);
    const data = typeof e.data === "string" ? Buffer.from(e.data, "utf8") : Buffer.from(e.data);
    const h = Buffer.alloc(2); h.writeUInt16LE(name.length);
    const l = Buffer.alloc(8); l.writeBigUInt64LE(BigInt(data.length));
    chunks.push(h, name, l, data);
  }
  return Buffer.concat(chunks);
}

export function buildFooter(payload) {
  const f = Buffer.alloc(FOOTER_LEN);
  f.writeBigUInt64LE(BigInt(payload.length), 0);
  f.writeUInt32LE(crc32(payload) >>> 0, 8);
  f.writeUInt32LE(0, 12);
  FOOTER_MAGIC.copy(f, 16);
  return f;
}

/** Retourne `exeBytes + payload + pied`. Refuse un exécutable qui contient déjà un paquet. */
export function appendPack(exeBytes, entries) {
  const exe = Buffer.from(exeBytes);
  if (exe.length >= FOOTER_LEN && exe.subarray(exe.length - 8).equals(FOOTER_MAGIC)) throw new Error("L'exécutable hôte contient déjà un paquet BERKIOS.");
  const payload = buildPayload(entries);
  return Buffer.concat([exe, payload, buildFooter(payload)]);
}

/** Lecture (tests / vérification après assemblage). */
export function readPack(all) {
  const buf = Buffer.from(all);
  if (buf.length < FOOTER_LEN || !buf.subarray(buf.length - 8).equals(FOOTER_MAGIC)) return null;
  const foot = buf.subarray(buf.length - FOOTER_LEN);
  const plen = Number(foot.readBigUInt64LE(0));
  if (plen > buf.length - FOOTER_LEN) throw new Error("Paquet tronqué");
  const payload = buf.subarray(buf.length - FOOTER_LEN - plen, buf.length - FOOTER_LEN);
  if ((crc32(payload) >>> 0) !== foot.readUInt32LE(8)) throw new Error("Somme de contrôle invalide");
  if (!payload.subarray(0, 4).equals(PAYLOAD_MAGIC) || payload[4] !== PACK_VERSION) throw new Error("Signature ou version invalide");
  const count = payload.readUInt32LE(5); let pos = 9; const out = new Map();
  for (let i = 0; i < count; i++) {
    const nl = payload.readUInt16LE(pos); pos += 2;
    const name = payload.toString("utf8", pos, pos + nl); pos += nl;
    const dl = Number(payload.readBigUInt64LE(pos)); pos += 8;
    out.set(name, payload.subarray(pos, pos + dl)); pos += dl;
  }
  return out;
}
