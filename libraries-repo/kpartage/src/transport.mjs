/**
 * Transport en mémoire : relie plusieurs moteurs KPartage d'un même processus.
 * Sert au développement, aux tests et aux appareils simulés. Les vrais transports (Wi-Fi, hotspot, Bluetooth…) viennent
 * de KConnect, le transfert de gros fichiers de KTransfer ; ils respectent le même contrat (voir engine.mjs).
 */
import path from 'node:path';
import { copyFileSync, constants, mkdirSync } from 'node:fs';
import { fail } from './errors.mjs';

export class MemoryHub {
  #engines = new Map();
  #offline = new Set();

  /** Raccorde un moteur et retourne son transport. */
  attach(engine) {
    this.#engines.set(engine.id, engine);
    const hub = this;
    let handler = null;
    const transport = {
      nom: 'memoire',
      onReceive(fn) { handler = fn; },
      async send(toId, encoded) {
        if (hub.#offline.has(toId) || hub.#offline.has(engine.id)) throw fail('hors_ligne', 'Appareil hors ligne.', 503);
        const target = hub.#engines.get(toId);
        if (!target) throw fail('hors_ligne', 'Appareil introuvable sur le réseau.', 503);
        return hub.#deliver(target, encoded);
      },
      async fetch({ offre, de, element, cibleAbs }) {
        const sender = hub.#engines.get(de);
        if (!sender || hub.#offline.has(de)) throw fail('hors_ligne', 'Expéditeur hors ligne.', 503);
        const offerId = offre.id;
        const copy = (src, dst) => { mkdirSync(path.dirname(dst), { recursive: true }); copyFileSync(src, dst, constants.COPYFILE_EXCL); };
        if (element.type === 'dossier') for (const f of element.fichiers) copy(sender._sourceAbsolue(offerId, element.id, f.chemin), path.join(cibleAbs, ...f.chemin.split('/')));
        else copy(sender._sourceAbsolue(offerId, element.id), cibleAbs);
      },
      receive: (encoded, meta) => handler?.(encoded, meta),
    };
    return transport;
  }

  #deliver(target, encoded) {
    // Le moteur cible reçoit via son propre transport (même chemin que le réseau réel).
    return target.recevoir(encoded);
  }

  /** Simule la perte de connexion d'un appareil. */
  coupure(id, horsLigne = true) { if (horsLigne) this.#offline.add(id); else this.#offline.delete(id); }
}
