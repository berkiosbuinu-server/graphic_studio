// Exécuteurs : SandboxRunner (Worker isolé : émulation et débogage) et RealRunner (processus réel via le Bridge).

/** Exécution isolée dans un Worker. Un Worker neuf par exécution : l'arrêt (cancel / délai) le détruit sans état résiduel. */
export class SandboxRunner {
  constructor({ workerUrl = new URL("../workers/sandbox-worker.js", import.meta.url), WorkerImpl = globalThis.Worker } = {}) { this.workerUrl = workerUrl; this.WorkerImpl = WorkerImpl; this.current = null; }
  get running() { return this.current !== null; }

  /** Résout toujours avec un résultat (jamais de rejet) : { ok, exitCode, error, trace?, cancelled?, timedOut?, … }. */
  run(request, { onOut = () => {}, onErr = () => {}, timeoutSec = 60 } = {}) {
    if (this.current) this.cancel();
    return new Promise((resolve) => {
      let worker;
      try { worker = new this.WorkerImpl(this.workerUrl, { type: "module" }); }
      catch (e) { resolve({ ok: false, exitCode: null, error: { code: "worker_unavailable", message: `Worker indisponible : ${e.message}`, phase: "run" }, output: [], steps: 0 }); return; }
      const finish = (result) => { clearTimeout(timer); worker.terminate(); if (this.current?.worker === worker) this.current = null; resolve(result); };
      const base = { ok: false, exitCode: null, output: [], steps: 0, diagnostics: [], trace: null };
      const timer = setTimeout(() => finish({ ...base, timedOut: true, error: { code: "timeout", message: `Délai de ${timeoutSec} s dépassé : exécution arrêtée.`, phase: "run" } }), timeoutSec * 1000);
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === "out") onOut(m.text); else if (m.type === "err") onErr(m.text);
        else if (m.type === "done") finish(m.result);
        else if (m.type === "fatal") finish({ ...base, error: { code: "worker_error", message: m.message, phase: "run" } });
      };
      worker.onerror = (e) => finish({ ...base, error: { code: "worker_error", message: e.message || "Erreur du Worker d'exécution.", phase: "run" } });
      this.current = { worker, finish, base };
      worker.postMessage({ request });
    });
  }
  cancel() { const c = this.current; if (c) c.finish({ ...c.base, cancelled: true, error: { code: "cancelled", message: "Exécution arrêtée.", phase: "run" } }); }
}

/** Exécution réelle : `berkios run` dans un processus enfant du Bridge ; sortie interrogée par appels longs (long polling). */
export class RealRunner {
  constructor(client, root) { this.client = client; this.root = root; this.sessionId = null; }
  get running() { return this.sessionId !== null; }

  /** Retourne { status: "exited"|"killed"|"timeout"|"lost", exitCode, durationMs }. Lève BridgeError si le démarrage échoue. */
  async run({ args = [], timeoutSec = 60 } = {}, { onOut = () => {}, onErr = () => {} } = {}) {
    const start = await this.client.call("/api/editor/run/start", { root: this.root, args, timeoutSec });
    this.sessionId = start.sessionId;
    let cursor = 0, last = { status: "running" };
    try {
      while (last.status === "running") {
        try { last = await this.client.call("/api/editor/run/poll", { sessionId: this.sessionId, cursor, waitMs: 1000 }); }
        catch (e) { if (e?.status === 404) return { status: "lost", exitCode: null, durationMs: 0 }; throw e; }
        cursor = last.cursor;
        for (const ev of last.events) (ev.stream === "err" ? onErr : onOut)(ev.text);
      }
      return { status: last.status, exitCode: last.exitCode, durationMs: last.durationMs };
    } finally { this.sessionId = null; }
  }
  async stop() { if (this.sessionId) { try { await this.client.call("/api/editor/run/stop", { sessionId: this.sessionId }); } catch { /* déjà terminé */ } } }
}
