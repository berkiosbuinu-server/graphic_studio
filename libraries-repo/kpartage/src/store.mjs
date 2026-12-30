/** Persistance de l'état de KPartage : fichier JSON écrit de façon atomique (0600) ou mémoire (tests, simulation). */
import path from 'node:path';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fail } from './errors.mjs';
import { STATE_FORMAT } from './constants.mjs';

export class MemoryStore {
  #state = null;
  load() { return this.#state ? structuredClone(this.#state) : null; }
  save(state) { this.#state = structuredClone(state); }
}

export class JsonFileStore {
  constructor(filename) {
    if (typeof filename !== 'string' || !filename) throw fail('stockage_invalide', 'Nom de fichier d\'état invalide.');
    this.filename = path.resolve(filename);
  }

  load() {
    let text;
    try { text = readFileSync(this.filename, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    let state;
    try { state = JSON.parse(text); } catch { throw fail('etat_corrompu', `Fichier d'état illisible : ${this.filename}`, 500); }
    if (state?.format !== STATE_FORMAT) throw fail('etat_incompatible', `Format d'état non pris en charge : ${String(state?.format).slice(0, 40)}`, 500);
    return state;
  }

  save(state) {
    mkdirSync(path.dirname(this.filename), { recursive: true });
    const tmp = `${this.filename}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
    renameSync(tmp, this.filename);
    try { chmodSync(this.filename, 0o600); } catch { /* systèmes de fichiers sans permissions POSIX */ }
  }
}
