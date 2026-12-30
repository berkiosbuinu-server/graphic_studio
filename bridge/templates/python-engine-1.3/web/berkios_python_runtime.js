/* BERKIOS PYTHON ENGINE 1.4 — Pyodide browser bridge.
 * Pin and self-host the exact Pyodide release for production/offline deployments.
 */
(() => {
  "use strict";
  const VERSION = "314.0.8";
  const CDN = `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`;
  const BASE = typeof globalThis.BERKIOS_PYODIDE_BASE_URL === "string"
    ? globalThis.BERKIOS_PYODIDE_BASE_URL.replace(/\/+$/, "") + "/"
    : CDN;
  let pyodidePromise;

  function loadScript() {
    if (globalThis.loadPyodide) return Promise.resolve();
    if (globalThis.__berkiosPyodideScript) return globalThis.__berkiosPyodideScript;
    globalThis.__berkiosPyodideScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `${BASE}pyodide.js`;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Impossible de charger Pyodide. Vérifiez le réseau ou l'hébergement local."));
      document.head.appendChild(script);
    });
    return globalThis.__berkiosPyodideScript;
  }

  async function getRuntime() {
    if (!pyodidePromise) {
      pyodidePromise = loadScript().then(() => globalThis.loadPyodide({ indexURL: BASE }));
    }
    return pyodidePromise;
  }

  async function run(code) {
    if (typeof code !== "string" || code.length > 100000) {
      throw new Error("Code Python absent ou supérieur à 100 Ko.");
    }
    const pyodide = await getRuntime();
    const stdout = [];
    const stderr = [];
    pyodide.setStdout({ batched: value => stdout.push(value) });
    pyodide.setStderr({ batched: value => stderr.push(value) });
    try {
      await pyodide.loadPackagesFromImports(code);
      await pyodide.runPythonAsync(code, { filename: "<berkios-component>" });
      return JSON.stringify({ ok: true, stdout: stdout.join("\n"), stderr: stderr.join("\n"), error: "" });
    } catch (error) {
      return JSON.stringify({ ok: false, stdout: stdout.join("\n"), stderr: stderr.join("\n"),
        error: String(error && error.message ? error.message : error) });
    }
  }

  globalThis.berkiosPythonRuntime = Object.freeze({ run, version: VERSION });
})();
