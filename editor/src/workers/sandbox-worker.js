// Worker d'exécution isolée : compile, exécute (et enregistre la trace de débogage) sans toucher au DOM ni au disque.
import { executeProgram } from "../core/executor.js";

self.onmessage = (event) => {
  const { request } = event.data ?? {};
  try {
    const result = executeProgram(request, {
      out: (text) => self.postMessage({ type: "out", text }),
      err: (text) => self.postMessage({ type: "err", text }),
    });
    self.postMessage({ type: "done", result });
  } catch (e) {
    self.postMessage({ type: "fatal", message: e?.message ?? String(e) });
  }
};
