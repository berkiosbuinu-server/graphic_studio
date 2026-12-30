/**
 * Graphe de dépendances incrémental et persistant pour les formules BERKIOS.
 * Persistance via un adaptateur { read(key), write(key, value) } (JSON/fichier/SQLite).
 */
const KEY = 'berkios.excel.dependency-graph.v1';
const CELL = /^\$?([A-Z]{1,3})\$?(\d+)$/i;

export class IncrementalDependencyGraph {
  constructor(adapter = null) {
    this.adapter = adapter;
    this.dependencies = new Map(); // formule -> cellules sources
    this.dependents = new Map();    // cellule source -> formules
    this.dirty = new Set();
  }
  static cellKey(sheet, address) { return `${String(sheet).toLowerCase()}!${String(address).replaceAll('$','').toUpperCase()}`; }
  setFormula(sheet, address, formula) {
    const target = IncrementalDependencyGraph.cellKey(sheet, address);
    this.removeFormula(target);
    if (typeof formula !== 'string' || !formula.trim().startsWith('=')) return;
    const refs = extractReferences(formula, sheet);
    this.dependencies.set(target, refs);
    for (const ref of refs) {
      if (!this.dependents.has(ref)) this.dependents.set(ref, new Set());
      this.dependents.get(ref).add(target);
    }
    this.dirty.add(target);
  }
  removeFormula(target) {
    const key = target.includes('!') ? `${target.slice(0, target.indexOf('!')).toLowerCase()}!${target.slice(target.indexOf('!') + 1).toUpperCase()}` : target;
    for (const ref of this.dependencies.get(key) ?? []) {
      this.dependents.get(ref)?.delete(key);
      if (this.dependents.get(ref)?.size === 0) this.dependents.delete(ref);
    }
    this.dependencies.delete(key);
    this.dirty.delete(key);
  }
  affectedBy(sheet, address, { includeSource = false } = {}) {
    const start = IncrementalDependencyGraph.cellKey(sheet, address);
    const found = new Set(), queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      if (includeSource) found.add(current);
      for (const next of this.dependents.get(current) ?? []) {
        if (!found.has(next)) { found.add(next); queue.push(next); }
      }
    }
    return [...found];
  }
  markChanged(sheet, address) { for (const key of this.affectedBy(sheet, address)) this.dirty.add(key); return [...this.dirty]; }
  takeDirty() { const result = [...this.dirty]; this.dirty.clear(); return result; }
  toJSON() {
    return { version: 1, dependencies: [...this.dependencies].map(([k,v]) => [k,[...v]]), dirty: [...this.dirty] };
  }
  async save() { if (this.adapter?.write) await this.adapter.write(KEY, this.toJSON()); }
  async load() {
    const data = await this.adapter?.read?.(KEY);
    if (!data || data.version !== 1 || !Array.isArray(data.dependencies)) return this;
    this.dependencies.clear(); this.dependents.clear(); this.dirty = new Set(data.dirty ?? []);
    for (const [target, refs] of data.dependencies) {
      this.dependencies.set(target, new Set(refs));
      for (const ref of refs) {
        if (!this.dependents.has(ref)) this.dependents.set(ref, new Set());
        this.dependents.get(ref).add(target);
      }
    }
    return this;
  }
}
function extractReferences(formula, defaultSheet) {
  const clean = formula.replace(/"(?:[^"]|"")*"/g, '""');
  const refs = new Set();
  const qualified = /(?:'((?:[^']|'')+)'|([A-Za-z_][\w .-]*))!\s*(\$?[A-Z]{1,3}\$?\d+)/gi;
  let masked = clean, m;
  while ((m = qualified.exec(clean))) {
    const sheet = m[1] ? m[1].replaceAll("''", "'") : m[2];
    refs.add(IncrementalDependencyGraph.cellKey(sheet, m[3]));
    masked = masked.replace(m[0], ' ');
  }
  const unqualified = /\$?[A-Z]{1,3}\$?\d+/gi;
  while ((m = unqualified.exec(masked))) refs.add(IncrementalDependencyGraph.cellKey(defaultSheet, m[0]));
  return refs;
}
