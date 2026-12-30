// Archive ZIP d'un site généré (moteur « site ») pour le publier sur l'hébergement BERKIOS (Studio → Hébergement → Site web).
// Aucune dépendance : node:zlib seulement. Le serveur d'hébergement relit l'archive avec son propre lecteur sécurisé.
import zlib from "node:zlib";
import { generateSiteFiles } from "./engines/site/index.mjs";

const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** Écrit une archive ZIP standard. `files` : Map ou tableau [chemin, contenu (string | Buffer)]. Chemins en UTF-8, horodatage fixe. */
export function zipFiles(files) {
  const entries = files instanceof Map ? [...files] : files, parts = [], central = []; let offset = 0;
  for (const [rel, content] of entries) {
    const name = Buffer.from(String(rel), "utf8"), data = Buffer.isBuffer(content) ? content : Buffer.from(content), crc = crc32(data);
    const packed = data.length > 64 ? zlib.deflateRawSync(data) : null, deflated = !!packed && packed.length < data.length, body = deflated ? packed : data, method = deflated ? 8 : 0;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(method, 8); lh.writeUInt32LE(0x21000000, 10);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, body);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(method, 10); ch.writeUInt32LE(0x21000000, 12);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, name); offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

/** Génère le site du projet et renvoie l'archive. `siteUrl` = adresse publique (sitemap, liens canoniques). */
export function buildSiteArchive({ project, siteUrl, runtime = null }) {
  const gen = generateSiteFiles({ project, siteUrl, runtime });
  if (!gen.ok) return { ok: false, status: 422, error: gen.error, message: gen.message };
  const zip = zipFiles(gen.files);
  return { ok: true, zip, fileCount: gen.files.size, bytes: zip.length, pages: gen.pages.map(({ name, title, path }) => ({ name, title, path })), warnings: gen.warnings, siteUrl: gen.siteUrl };
}
