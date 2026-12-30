// Conversion de l'icône du projet (URL de données) en fichiers utilisables par les moteurs natifs.
// Le format .ico accepte des images PNG embarquées (Windows Vista et suivants) : on enveloppe
// donc simplement le PNG dans un conteneur ICO, sans bibliothèque externe.

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Décode une URL de données base64. Retourne { mime, bytes } ou null. */
export function decodeDataUrl(value) {
  const m = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(String(value || ""));
  if (!m) return null;
  return { mime: m[1].toLowerCase(), bytes: Buffer.from(m[2], "base64") };
}

/** Dimensions d'un PNG (lues dans l'en-tête IHDR) ou null si ce n'est pas un PNG valide. */
export function pngSize(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIG)) return null;
  if (bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Enveloppe un PNG dans un fichier .ico à une seule image (256 px max). */
export function pngToIco(png) {
  const size = pngSize(png);
  if (!size) throw new Error("L'icône n'est pas un PNG valide.");
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  header[6] = size.width >= 256 ? 0 : size.width;
  header[7] = size.height >= 256 ? 0 : size.height;
  header[8] = 0; header[9] = 0;
  header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png]);
}

/**
 * Prépare les icônes depuis `project.icon`.
 * Retourne { png?, ico?, warning? } : `png` sert à la fenêtre, `ico` à l'EXE et à l'installateur.
 */
export function prepareIcons(dataUrl) {
  if (!dataUrl) return {};
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded) return { warning: "Icône ignorée : format de données invalide." };
  if (decoded.mime === "image/png" && pngSize(decoded.bytes)) return { png: decoded.bytes, ico: pngToIco(decoded.bytes) };
  if (decoded.mime === "image/x-icon" || decoded.mime === "image/vnd.microsoft.icon") return { ico: decoded.bytes };
  return { warning: `Icône ${decoded.mime} non convertie : utilisez un PNG ou un ICO pour personnaliser l'EXE.` };
}
