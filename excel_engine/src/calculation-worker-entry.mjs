import { parentPort, workerData } from 'node:worker_threads';
import { recalculateWorkbook } from './formula-runtime.mjs';
try {
  const diagnostics = recalculateWorkbook(workerData.sheets, workerData.options);
  parentPort.postMessage({ ok: true, result: { sheets: workerData.sheets, diagnostics } });
} catch (error) {
  parentPort.postMessage({ ok: false, error: error?.stack || String(error) });
}
