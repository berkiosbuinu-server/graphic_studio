// Stockage d'un projet : même interface pour un vrai dossier (via le Bridge) et pour la mémoire du navigateur.
//   tree() → { entries: [{ path, type: "dir"|"file", size? }], truncated }
//   read(path) → { content, version }      write(path, content, version?) → { version }
//   create(path, { kind, content })        rename(from, to)       remove(path)
// `version` sert à détecter une modification extérieure (date de modification côté disque, compteur en mémoire).

export class BridgeStore {
  constructor(client, root) { this.kind = "bridge"; this.client = client; this.root = root; this.name = root.split(/[\\/]/).filter(Boolean).pop() ?? root; this.canRunReal = true; }
  tree() { return this.client.call("/api/editor/fs/tree", { root: this.root }); }
  async read(path) { const r = await this.client.call("/api/editor/fs/read", { root: this.root, path }); return { content: r.content, version: r.mtimeMs }; }
  async write(path, content, version) { const r = await this.client.call("/api/editor/fs/write", { root: this.root, path, content, ...(Number.isFinite(version) ? { expectedMtimeMs: version } : {}) }); return { version: r.mtimeMs }; }
  async create(path, { kind = "file", content = "" } = {}) { await this.client.call("/api/editor/fs/create", { root: this.root, path, kind, content }); }
  async rename(from, to) { await this.client.call("/api/editor/fs/rename", { root: this.root, from, to }); }
  async remove(path) { await this.client.call("/api/editor/fs/delete", { root: this.root, path }); }
  async close() { try { await this.client.call("/api/editor/project/close", { root: this.root }); } catch { /* déjà fermé */ } }
}

const MEM_PREFIX = "berkios.editor.project.";
const safe = (p) => typeof p === "string" && p && !p.startsWith("/") && !/^[A-Za-z]:/.test(p) && p.split("/").every((s) => s && s !== "." && s !== "..");
const fail = (code, message) => { const e = new Error(message); e.code = code; throw e; };

export class MemoryStore {
  constructor(id, files = {}, storage = globalThis.localStorage) {
    this.kind = "memory"; this.id = id; this.root = `memoire:${id}`; this.name = id; this.canRunReal = false; this.storage = storage;
    this.files = new Map(Object.entries(files)); this.dirs = new Set(); this.versions = new Map([...this.files.keys()].map((k) => [k, 1]));
  }
  static load(id, storage = globalThis.localStorage) {
    const raw = storage?.getItem(MEM_PREFIX + id);
    if (!raw) return null;
    try { const d = JSON.parse(raw); const s = new MemoryStore(id, d.files ?? {}, storage); for (const dir of d.dirs ?? []) s.dirs.add(dir); return s; } catch { return null; }
  }
  static list(storage = globalThis.localStorage) {
    const out = [];
    for (let i = 0; i < (storage?.length ?? 0); i++) { const k = storage.key(i); if (k?.startsWith(MEM_PREFIX)) out.push(k.slice(MEM_PREFIX.length)); }
    return out.sort();
  }
  #persist() { try { this.storage?.setItem(MEM_PREFIX + this.id, JSON.stringify({ files: Object.fromEntries(this.files), dirs: [...this.dirs] })); } catch { fail("storage_full", "Stockage du navigateur plein : supprimez des projets."); } }
  #check(p) { if (!safe(p)) fail("invalid_path", `Chemin non autorisé : ${p}`); }
  async tree() {
    const dirs = new Set(this.dirs), entries = [];
    for (const f of this.files.keys()) { const parts = f.split("/"); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/")); }
    for (const d of dirs) entries.push({ path: d, type: "dir" });
    for (const [p, c] of this.files) entries.push({ path: p, type: "file", size: c.length });
    entries.sort((a, b) => a.path.localeCompare(b.path));
    return { entries, truncated: false };
  }
  async read(path) { this.#check(path); if (!this.files.has(path)) fail("not_found", `Fichier introuvable : ${path}`); return { content: this.files.get(path), version: this.versions.get(path) }; }
  async write(path, content) { this.#check(path); this.files.set(path, content); const v = (this.versions.get(path) ?? 0) + 1; this.versions.set(path, v); this.#persist(); return { version: v }; }
  async create(path, { kind = "file", content = "" } = {}) {
    this.#check(path);
    if (this.files.has(path) || this.dirs.has(path)) fail("exists", "Ce nom existe déjà.");
    if (kind === "dir") this.dirs.add(path); else { this.files.set(path, content); this.versions.set(path, 1); }
    this.#persist();
  }
  async rename(from, to) {
    this.#check(from); this.#check(to);
    if (this.files.has(to) || this.dirs.has(to)) fail("exists", "La destination existe déjà.");
    if (this.files.has(from)) { this.files.set(to, this.files.get(from)); this.files.delete(from); this.versions.set(to, 1); this.versions.delete(from); }
    else { for (const f of [...this.files.keys()]) if (f.startsWith(from + "/")) { this.files.set(to + f.slice(from.length), this.files.get(f)); this.files.delete(f); } if (this.dirs.delete(from)) this.dirs.add(to); }
    this.#persist();
  }
  async remove(path) {
    this.#check(path);
    this.files.delete(path); this.dirs.delete(path);
    for (const f of [...this.files.keys()]) if (f.startsWith(path + "/")) this.files.delete(f);
    for (const d of [...this.dirs]) if (d.startsWith(path + "/")) this.dirs.delete(d);
    this.#persist();
  }
  async close() {}
  /** Supprime le projet du navigateur. */
  destroy() { this.storage?.removeItem(MEM_PREFIX + this.id); }
  /** Écrit le projet tel quel (appelé à la création). */
  save() { this.#persist(); return this; }
}
