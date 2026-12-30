"""BERKIOS Python Android entry point for Chaquopy."""
import contextlib
import io
import json
import traceback

def run(code):
    stdout = io.StringIO()
    stderr = io.StringIO()
    namespace = {"__name__": "__main__"}
    try:
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            exec(compile(code, "<berkios-component>", "exec"), namespace, namespace)
        return json.dumps({"ok": True, "stdout": stdout.getvalue(), "stderr": stderr.getvalue(), "error": ""})
    except BaseException as exc:
        traceback.print_exc(file=stderr)
        return json.dumps({"ok": False, "stdout": stdout.getvalue(), "stderr": stderr.getvalue(),
                           "error": f"{type(exc).__name__}: {exc}"})
