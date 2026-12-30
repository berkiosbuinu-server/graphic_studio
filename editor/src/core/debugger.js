// Contrôleur de débogage sur une trace enregistrée : pas à pas, points d'arrêt, pas arrière.
// La trace vient de executeProgram({ debug: true }).trace ; ce module est pur (aucun DOM).

export class DebugController {
  /** @param trace { files, entries, output, truncated }  @param opts { breakpoints: {file: [lignes]}, error?: {message,file,line} , exitCode } */
  constructor(trace, { breakpoints = {}, error = null, exitCode = null } = {}) {
    this.trace = trace; this.error = error; this.exitCode = exitCode;
    this.breakpoints = new Map(Object.entries(breakpoints).map(([f, ls]) => [f, new Set(ls)]));
    this.index = 0;
    this.finished = trace.entries.length === 0;
  }
  get length() { return this.trace.entries.length; }
  get entry() { return this.trace.entries[Math.min(this.index, this.length - 1)] ?? null; }
  fileOf(e) { return this.trace.files[e.f]; }
  isBreakpoint(e) { return !!e && !!this.breakpoints.get(this.fileOf(e))?.has(e.l); }
  setBreakpoints(bp) { this.breakpoints = new Map(Object.entries(bp).map(([f, ls]) => [f, new Set(ls)])); }

  /** Démarre : s'arrête au 1er point d'arrêt s'il y en a, sinon à la première instruction (stopOnEntry) ou à la fin. */
  start({ stopOnEntry = true } = {}) {
    this.index = 0; this.finished = this.length === 0;
    if (!this.finished && !(stopOnEntry || this.isBreakpoint(this.entry))) this.continue();
    return this.state();
  }
  #goto(j) { if (j >= this.length) { this.index = this.length - 1; this.finished = true; } else { this.index = Math.max(0, j); this.finished = false; } return this.state(); }
  stepInto() { return this.finished ? this.state() : this.#goto(this.index + 1); }
  stepOver() {
    if (this.finished) return this.state();
    const d = this.entry.d;
    for (let j = this.index + 1; j < this.length; j++) if (this.trace.entries[j].d <= d) return this.#goto(j);
    return this.#goto(this.length);
  }
  stepOut() {
    if (this.finished) return this.state();
    const d = this.entry.d;
    if (d === 0) return this.#goto(this.length);
    for (let j = this.index + 1; j < this.length; j++) if (this.trace.entries[j].d < d) return this.#goto(j);
    return this.#goto(this.length);
  }
  stepBack() { return this.#goto(this.finished ? this.length - 1 : Math.max(0, this.index - 1)); }
  continue() {
    if (this.finished) return this.state();
    for (let j = this.index + 1; j < this.length; j++) if (this.isBreakpoint(this.trace.entries[j])) return this.#goto(j);
    return this.#goto(this.length);
  }
  runToLine(file, line) {
    for (let j = this.index + 1; j < this.length; j++) { const e = this.trace.entries[j]; if (e.l === line && this.fileOf(e) === file) return this.#goto(j); }
    return this.#goto(this.length);
  }
  /** Pile d'appels : pour chaque profondeur, dernière instruction exécutée à ce niveau jusqu'à l'étape courante (la plus profonde d'abord). */
  stack() {
    const cur = this.entry; if (!cur) return [];
    const frames = [];
    let want = cur.d;
    for (let j = Math.min(this.index, this.length - 1); j >= 0 && want >= 0; j--) {
      const e = this.trace.entries[j];
      if (e.d === want) { frames.push({ fn: e.fn, file: this.fileOf(e), line: e.l, depth: e.d }); want--; }
    }
    return frames;
  }
  /** État complet à afficher : position, pile, variables, sortie produite avant l'instruction courante. */
  state() {
    const e = this.entry;
    const outLen = this.finished ? this.trace.output.length : e?.o ?? 0;
    const status = !this.finished ? "paused" : this.error && this.error.phase !== "debug" ? "error" : this.trace.truncated ? "truncated" : "finished";
    return {
      status, index: this.index, total: this.length,
      file: e ? this.fileOf(e) : null, line: this.finished ? null : e?.l ?? null, kind: e?.k ?? null,
      vars: e?.v ?? [], stack: this.stack(), output: this.trace.output.slice(0, outLen),
      exitCode: this.finished ? this.exitCode : null, error: this.finished ? this.error : null,
    };
  }
}
