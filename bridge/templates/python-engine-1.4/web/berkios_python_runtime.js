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
  let executionQueue = Promise.resolve();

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
    const task = executionQueue.then(() => runNow(code));
    executionQueue = task.then(() => undefined, () => undefined);
    return task;
  }

  async function runNow(code) {
    if (typeof code !== "string" || code.length > 100000) {
      throw new Error("Code Python absent ou supérieur à 100 Ko.");
    }
    const pyodide = await getRuntime();
    const wrapper = `
import contextlib, io, json, traceback, builtins
_src = ${JSON.stringify(code)}
_out, _err, _widget_outputs = io.StringIO(), io.StringIO(), []
_ns = globals().setdefault("__berkios_session_ns", {"__name__": "__main__"})
_before = {k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool))}
def _berkios_print(*values, sep=" ", end="\\n", file=None, flush=False,
                   target=None, component=None, to=None):
    destination = target if target is not None else (component if component is not None else to)
    text = sep.join(str(value) for value in values) + end
    if destination is None:
        (file if file is not None else _out).write(text)
        if flush and file is not None:
            file.flush()
    else:
        _widget_outputs.append({"target": str(destination), "text": text})
_ns["print"] = _berkios_print
try:
    with contextlib.redirect_stdout(_out), contextlib.redirect_stderr(_err):
        exec(compile(_src, "<berkios-component>", "exec"), _ns, _ns)
    _result = {"ok": True, "stdout": _out.getvalue(), "stderr": _err.getvalue(),
               "widget_outputs": _widget_outputs, "exports": {k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool)) and (k not in _before or _before[k] != v or type(_before[k]) is not type(v))}, "error": ""}
except BaseException as _exc:
    _result = {"ok": False, "stdout": _out.getvalue(), "stderr": _err.getvalue(),
               "widget_outputs": _widget_outputs, "exports": {}, "error": str(_exc),
               "traceback": traceback.format_exc()}
json.dumps(_result)
`;
    try {
      await pyodide.loadPackagesFromImports(code);
      return await pyodide.runPythonAsync(wrapper, { filename: "<berkios-component-wrapper>" });
    } catch (error) {
      return JSON.stringify({ ok: false, stdout: "", stderr: "",
        widget_outputs: [], error: String(error && error.message ? error.message : error) });
    }
  }

  globalThis.berkiosPythonRuntime = Object.freeze({ run, version: VERSION });
})();
