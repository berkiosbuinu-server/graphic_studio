// Modification du AndroidManifest.xml binaire : textes (paquet, nom, version) et entiers (versionCode, orientation).

const UTF8 = 0x100;

function readPool(chunk) {
  const count = chunk.readUInt32LE(8), styles = chunk.readUInt32LE(12), utf8 = (chunk.readUInt32LE(16) & UTF8) !== 0;
  if (styles) throw new Error("Manifeste inattendu : textes stylés.");
  const start = chunk.readUInt32LE(20);
  return Array.from({ length: count }, (_, i) => {
    let at = start + chunk.readUInt32LE(28 + i * 4);
    if (utf8) {
      at += chunk[at] & 0x80 ? 2 : 1; // longueur en caractères
      let length = chunk[at++];
      if (length & 0x80) length = ((length & 0x7f) << 8) | chunk[at++];
      return chunk.toString("utf8", at, at + length);
    }
    let length = chunk.readUInt16LE(at);
    at += 2;
    if (length & 0x8000) { length = ((length & 0x7fff) << 16) | chunk.readUInt16LE(at); at += 2; }
    return chunk.toString("utf16le", at, at + length * 2);
  });
}

function writePool(strings) {
  const offsets = Buffer.alloc(strings.length * 4), parts = [];
  let size = 0;
  strings.forEach((text, i) => {
    offsets.writeUInt32LE(size, i * 4);
    if (text.length > 0x7fff) throw new Error("Texte trop long pour le manifeste.");
    const part = Buffer.alloc(2 + text.length * 2 + 2);
    part.writeUInt16LE(text.length, 0);
    part.write(text, 2, "utf16le");
    parts.push(part);
    size += part.length;
  });
  const padding = (4 - (size % 4)) % 4;
  const header = Buffer.alloc(28);
  const total = 28 + offsets.length + size + padding;
  header.writeUInt16LE(0x0001, 0);
  header.writeUInt16LE(28, 2);
  header.writeUInt32LE(total, 4);
  header.writeUInt32LE(strings.length, 8);
  header.writeUInt32LE(28 + offsets.length, 20);
  return Buffer.concat([header, offsets, ...parts, Buffer.alloc(padding)]);
}

/** texts : { ancien: nouveau } ; numbers : { nomAttribut: valeur entière }. */
export function patchManifest(xml, { texts = {}, numbers = {} }) {
  if (xml.readUInt16LE(0) !== 0x0003) throw new Error("Manifeste binaire attendu.");
  const chunks = [];
  for (let at = 8; at < xml.length; at += xml.readUInt32LE(at + 4)) chunks.push(Buffer.from(xml.subarray(at, at + xml.readUInt32LE(at + 4))));
  const strings = readPool(chunks[0]);
  const left = new Set([...Object.keys(texts), ...Object.keys(numbers)]);
  for (const chunk of chunks) {
    if (chunk.readUInt16LE(0) !== 0x0102) continue; // début d'élément
    const first = 16 + chunk.readUInt16LE(24), size = chunk.readUInt16LE(26), count = chunk.readUInt16LE(28);
    for (let i = 0; i < count; i += 1) {
      const at = first + i * size;
      const name = strings[chunk.readUInt32LE(at + 4)];
      if (Object.hasOwn(numbers, name)) { chunk.writeUInt32LE(numbers[name] >>> 0, at + 16); left.delete(name); }
    }
  }
  const patched = strings.map((text) => {
    if (!Object.hasOwn(texts, text)) return text;
    left.delete(text);
    return texts[text];
  });
  if (left.size) throw new Error(`Manifeste du client non reconnu : ${[...left].join(", ")}.`);
  chunks[0] = writePool(patched);
  const body = Buffer.concat(chunks);
  const header = Buffer.from(xml.subarray(0, 8));
  header.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([header, body]);
}
