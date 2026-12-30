/** Client worker_threads : calcule un classeur sans bloquer le thread UI Node/Electron. */
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
const workerUrl = new URL('./calculation-worker-entry.mjs', import.meta.url);
export function recalculateInWorker(sheets, options = {}, { timeoutMs = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl, { workerData: { sheets, options } });
    let settled = false;
    const finish = (fn, value) => { if (settled) return; settled = true; clearTimeout(timer); fn(value); };
    const timer = setTimeout(() => { worker.terminate(); finish(reject, new Error(`Calcul worker dépassant ${timeoutMs} ms`)); }, timeoutMs);
    worker.once('message', msg => msg.ok ? finish(resolve, msg.result) : finish(reject, new Error(msg.error)));
    worker.once('error', err => finish(reject, err));
    worker.once('exit', code => { if (code && !settled) finish(reject, new Error(`Worker arrêté (code ${code})`)); });
  });
}
