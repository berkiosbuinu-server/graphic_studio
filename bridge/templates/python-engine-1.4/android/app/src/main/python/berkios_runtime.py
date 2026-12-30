"""BERKIOS Python Android entry point for Chaquopy.

print(...) writes to the BERKIOS message output by default.
print(..., target="widget_id") updates a text-capable BERKIOS component.
"""
import contextlib
import io
import json
import traceback
import builtins
import threading

# Un espace de noms unique pour toute la durée de vie du processus Chaquopy.
_NAMESPACE = {"__name__": "__main__"}
_LOCK = threading.RLock()


def run(code):
    stdout = io.StringIO()
    stderr = io.StringIO()
    widget_outputs = []
    builtin_print = builtins.print

    def berkios_print(*values, sep=" ", end="\n", file=None, flush=False,
                      target=None, component=None, to=None):
        destination = target if target is not None else (
            component if component is not None else to
        )
        text = sep.join(str(value) for value in values) + end
        if destination is None:
            (file if file is not None else stdout).write(text)
            if flush and file is not None:
                file.flush()
        else:
            widget_outputs.append({"target": str(destination), "text": text})

    namespace = _NAMESPACE
    namespace["print"] = berkios_print
    before = {k: v for k, v in namespace.items() if not k.startswith("_") and isinstance(v, (str, int, float, bool))}
    try:
        with _LOCK, contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            exec(compile(code, "<berkios-component>", "exec"), namespace, namespace)
        return json.dumps({
            "ok": True, "stdout": stdout.getvalue(), "stderr": stderr.getvalue(),
            "widget_outputs": widget_outputs,
            "exports": {k: v for k, v in namespace.items() if not k.startswith("_") and isinstance(v, (str, int, float, bool)) and (k not in before or before[k] != v or type(before[k]) is not type(v))},
            "error": ""
        })
    except BaseException as exc:
        traceback.print_exc(file=stderr)
        return json.dumps({
            "ok": False, "stdout": stdout.getvalue(), "stderr": stderr.getvalue(),
            "widget_outputs": widget_outputs, "exports": {},
            "error": f"{type(exc).__name__}: {exc}"
        })
