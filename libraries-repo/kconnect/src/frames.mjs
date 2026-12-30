/** Trames TCP : 4 octets (longueur, big-endian) + JSON UTF-8. Une requête, une réponse, puis fermeture. */
import { fail } from '../../kpartage/src/errors.mjs';

export const MAX_FRAME_BYTES = 2 * 1024 * 1024; // 1 Mio d'enveloppe + marge du chiffrement base64

export function encodeFrame(obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  if (body.length > MAX_FRAME_BYTES) throw fail('trame_trop_grande', 'Trame trop volumineuse.', 413);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  return Buffer.concat([head, body]);
}

/** Assemble des morceaux TCP en trames. Lève dès qu'une longueur annoncée dépasse la limite (avant d'allouer). */
export class FrameReader {
  #buf = Buffer.alloc(0);
  constructor(max = MAX_FRAME_BYTES) { this.max = max; }

  push(chunk) {
    this.#buf = Buffer.concat([this.#buf, chunk]);
    const out = [];
    for (;;) {
      if (this.#buf.length < 4) break;
      const len = this.#buf.readUInt32BE(0);
      if (len > this.max || len === 0) throw fail('trame_invalide', 'Longueur de trame invalide.');
      if (this.#buf.length < 4 + len) break;
      const text = this.#buf.subarray(4, 4 + len).toString('utf8');
      this.#buf = this.#buf.subarray(4 + len);
      let obj;
      try { obj = JSON.parse(text); } catch { throw fail('trame_invalide', 'Trame illisible.'); }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw fail('trame_invalide', 'Trame invalide.');
      out.push(obj);
    }
    return out;
  }
}
