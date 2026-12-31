"""Démarrage du moteur BERKIOS dans Pyodide (Android) : fichiers persistants, voix, événements."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import traceback
from pathlib import Path

import berkios_host  # fourni par app.js

HOME = Path("/home/berkios")
LIMIT = 4_000_000  # taille maximale sauvegardée
VOICES = {"spd-say", "say", "espeak", "espeak-ng"}
runtime = None


class _Speech:
    """Android n'a pas de processus système : les commandes de synthèse vocale vont à la voix Android."""

    def __init__(self, args, *extra, **options):
        command = [args] if isinstance(args, str) else [str(a) for a in args]
        name = os.path.basename(command[0]) if command else ""
        if name not in VOICES:
            raise OSError(f"Commande système indisponible sur Android : {name}")
        language, rate, words = "fr", 1.0, []
        rest = iter(command[1:])
        for item in rest:
            if item in ("-l", "-v"):
                language = next(rest, language)
            elif item == "-r" or item == "-s":
                speed = float(next(rest, "0") or 0)
                # spd-say : -100 à 100 ; say et espeak : mots par minute
                rate = 1 + speed / 100 if name == "spd-say" else speed / 180
            else:
                words.append(item)
        berkios_host.speak(" ".join(words), language, max(0.3, min(rate, 3.0)))
        self.returncode = 0

    def wait(self, timeout=None):
        return 0

    poll = wait

    def communicate(self, input=None, timeout=None):
        return (None, None)

    def __enter__(self):
        return self

    def __exit__(self, *error):
        return False


def restore(saved: str):
    for name, content in (json.loads(saved) if saved else {}).items():
        target = HOME / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(base64.b64decode(content))


def snapshot() -> str:
    files, total = {}, 0
    for path in sorted(HOME.rglob("*")):
        if path.is_file():
            total += path.stat().st_size
            if total > LIMIT:
                break
            files[str(path.relative_to(HOME))] = base64.b64encode(path.read_bytes()).decode()
    return json.dumps(files)


def start(project: str, saved: str = ""):
    global runtime
    HOME.mkdir(parents=True, exist_ok=True)
    os.environ["HOME"] = str(HOME)
    try:
        restore(saved)
    except (ValueError, OSError):
        traceback.print_exc()  # sauvegarde illisible : on repart sans elle
    subprocess.Popen = _Speech
    os.chdir(os.path.dirname(project))
    from berkios_installer.runtime import Runtime

    runtime = Runtime(project)


def step(event: str = "") -> str:
    try:
        if event:
            runtime.event(json.loads(event))
        return json.dumps(runtime.state())
    except BaseException as error:  # la fenêtre doit toujours recevoir une réponse
        traceback.print_exc()
        return json.dumps({"fatal": f"{type(error).__name__}: {error}"})
