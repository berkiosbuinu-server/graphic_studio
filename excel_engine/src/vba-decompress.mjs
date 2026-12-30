/**
 * Décompression MS-OVBA (§2.4.1) : format de compression des flux `dir` et des modules d'un
 * projet VBA (vbaProject.bin). Sans dépendance, sans Buffer : fonctionne aussi dans le navigateur.
 *
 * Conteneur : 1 octet de signature 0x01, puis des « chunks » de 4096 octets décompressés au plus.
 * En-tête de chunk (16 bits LE) : bits 0-11 = taille du chunk - 3 ; bits 12-14 = 0b011 ; bit 15 = compressé.
 * Un chunk non compressé contient exactement 4096 octets bruts.
 */
const CHUNK_SIZE = 4096;
export const DEFAULT_MAX_OUTPUT_BYTES = 16 * 1024 * 1024; // protège contre les « zip bombs »

export class VbaDecompressError extends Error {
  constructor(message, offset) { super(message); this.name = 'VbaDecompressError'; this.offset = offset; }
}

/** Nombre de bits d'offset d'un jeton de copie, selon la position courante dans le chunk (§2.4.1.3.19.1). */
export function copyTokenBitCount(difference) {
  let bits = 4;
  while ((1 << bits) < difference) bits++;
  return bits;
}

/**
 * @param {Uint8Array} data  flux compressé (commence par 0x01)
 * @param {{ maxOutputBytes?: number }} [options]
 * @returns {Uint8Array}
 */
export function decompressVba(data, options = {}) {
  const maxOutput = Number.isFinite(options.maxOutputBytes) ? options.maxOutputBytes : DEFAULT_MAX_OUTPUT_BYTES;
  if (!data || data.length < 1) throw new VbaDecompressError('Flux VBA vide.', 0);
  if (data[0] !== 0x01) throw new VbaDecompressError(`Signature de compression VBA invalide (0x${data[0].toString(16)} au lieu de 0x01).`, 0);
  const out = [];
  let outLen = 0;
  let pos = 1;
  while (pos < data.length) {
    if (pos + 2 > data.length) throw new VbaDecompressError('En-tête de chunk VBA tronqué.', pos);
    const header = data[pos] | (data[pos + 1] << 8);
    if (((header >> 12) & 0x7) !== 0b011) throw new VbaDecompressError('Signature de chunk VBA invalide.', pos);
    const compressed = (header & 0x8000) !== 0;
    const chunkEnd = pos + (header & 0x0fff) + 3;
    if (chunkEnd > data.length) throw new VbaDecompressError('Chunk VBA tronqué (taille déclarée supérieure au flux).', pos);
    pos += 2;
    if (!compressed) {
      if (pos + CHUNK_SIZE > data.length) throw new VbaDecompressError('Chunk VBA non compressé tronqué.', pos);
      if (outLen + CHUNK_SIZE > maxOutput) throw new VbaDecompressError('Flux VBA décompressé trop volumineux.', pos);
      for (let i = 0; i < CHUNK_SIZE; i++) out.push(data[pos + i]);
      outLen += CHUNK_SIZE;
      pos += CHUNK_SIZE;
      continue;
    }
    const chunkStart = outLen;
    while (pos < chunkEnd) {
      const flags = data[pos++];
      for (let bit = 0; bit < 8 && pos < chunkEnd; bit++) {
        if (((flags >> bit) & 1) === 0) { // littéral
          if (outLen >= maxOutput) throw new VbaDecompressError('Flux VBA décompressé trop volumineux.', pos);
          out.push(data[pos++]); outLen++;
          continue;
        }
        if (pos + 2 > chunkEnd) throw new VbaDecompressError('Jeton de copie VBA tronqué.', pos);
        const token = data[pos] | (data[pos + 1] << 8); pos += 2;
        const difference = outLen - chunkStart;
        if (difference === 0) throw new VbaDecompressError('Jeton de copie VBA sans donnée précédente.', pos - 2);
        const bits = copyTokenBitCount(difference);
        const lengthMask = 0xffff >> bits;
        const length = (token & lengthMask) + 3;
        const offset = (token >> (16 - bits)) + 1;
        if (offset > difference) throw new VbaDecompressError('Jeton de copie VBA hors du chunk courant.', pos - 2);
        if (outLen + length > maxOutput) throw new VbaDecompressError('Flux VBA décompressé trop volumineux.', pos - 2);
        for (let i = 0; i < length; i++) out.push(out[outLen - offset + i]); // copie octet par octet : chevauchement autorisé
        outLen += length;
      }
    }
    if (outLen - chunkStart > CHUNK_SIZE) throw new VbaDecompressError('Chunk VBA décompressé supérieur à 4096 octets.', pos);
  }
  return Uint8Array.from(out);
}
