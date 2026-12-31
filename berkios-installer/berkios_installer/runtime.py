from __future__ import annotations

import json
import secrets
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import berkios

from . import media

SUPPORTED = {"label", "button", "input", "checkbox", "switch", "slider", "dropdown", "select", "panel", "image",
             "radio", "datepicker", "kpi", "chart", "table", "datatable",
             "camera", "qrscanner", "audiorecorder", "video", "pdfreader", "drawing", "gamecanvas"}
# Pour ces composants, « text » est le libellé ; la saisie va dans « value ».
VALUED = {"gamecanvas", "qrscanner", "audiorecorder", "pdfreader", "drawing", "checkbox", "switch", "radio", "slider", "dropdown", "select", "datepicker"}


def grid(widget: dict) -> tuple[list[str], list[list[str]]]:
    """Colonnes (liste, JSON ou « clé:Libellé:type, … ») et lignes (listes ou dictionnaires)."""
    columns = widget.get("columns") or []
    if isinstance(columns, str):
        columns = json.loads(columns) if columns.lstrip().startswith("[") else [c.strip() for c in columns.split(",") if c.strip()]
    pairs = []
    for column in columns:
        if isinstance(column, dict):
            key = str(column.get("key") or column.get("field") or column.get("label", ""))
            pairs.append((key, str(column.get("label") or key)))
        else:
            parts = str(column).split(":")
            pairs.append((parts[0], parts[1] if len(parts) > 1 else parts[0]))
    rows = widget.get("rows") or []
    if not pairs and rows and isinstance(rows[0], dict):
        pairs = [(k, k) for k in rows[0]]
    cells = [[str(r.get(k, "")) for k, _ in pairs] if isinstance(r, dict)
             else [str(r[i]) if i < len(r) else "" for i in range(len(pairs))] for r in rows]
    return [label for _, label in pairs], cells


class Runtime:
    def __init__(self, project_file: str | Path):
        path = Path(project_file)
        self.app = berkios.load(path)
        data = self.app.data
        self.interface_id = data.get("mainInterfaceId") or data.get("activeInterfaceId") or data["interfaces"][0]["id"]
        self.error = ""
        self.lock = threading.Lock()
        self.scripts: dict[str, dict] = {}
        self.loaded: set[str] = set()
        for widget in self.app._records():  # app["case"].value existe avant toute saisie
            if widget.get("type") in VALUED:
                widget.setdefault("value", "")
        name = "".join(c for c in data.get("name", "app") if c.isalnum()) or "app"
        self.folder = Path.home() / ".berkios" / name
        self.folder.mkdir(parents=True, exist_ok=True)
        self.data = Data(data, self.folder)
        self.recorders: dict[str, media.Recorder] = {}
        self.tick = 0
        self.space = {"data_model": self.data, "set_timer": self.set_timer, "app": self.app, "berkios_set": self.set_text, "berkios_open": self.open}
        main = path.parent / "pyCode" / "main.py"
        code = main.read_text(encoding="utf-8-sig") if main.exists() else data.get("pyCode", "")
        self.space.update(__file__=str(main), __name__="__main__")
        self._safe(lambda: exec(compile(code, "pyCode/main.py", "exec"), self.space))
        self.app = self.space["app"]  # main.py peut recharger le projet avec berkios.load

    def _safe(self, action):
        try:
            action()
        except Exception as error:  # l'erreur du code utilisateur est affichée dans la fenêtre
            traceback.print_exc()
            self.error = f"{type(error).__name__}: {error}"

    def set_timer(self, milliseconds: int):
        """Émet l'événement « tick » des composants de jeu (0 pour arrêter)."""
        self.tick = max(30, int(milliseconds)) if milliseconds else 0

    def _native(self, event: str, widget: dict) -> str:
        """Action intégrée du composant, avant le code utilisateur ; renvoie l'événement à émettre."""
        kind = widget["type"]
        if event == "capture" and kind in ("camera", "qrscanner"):
            frame = media.capture()
            widget["image"] = media.frame_uri(frame)
            if kind == "qrscanner":
                widget["value"] = media.read_qr(frame)
            return "change"
        if event == "record" and kind == "audiorecorder":
            recorder = self.recorders.pop(widget["id"], None)
            widget["recording"] = recorder is None
            if recorder:
                widget["value"] = recorder.stop()
                return "change"
            self.recorders[widget["id"]] = media.Recorder(self.folder / (widget["id"] + ".wav"))
        if event == "open" and kind in ("video", "audiorecorder"):
            media.open_external(widget.get("videoSrc") or widget.get("src") or widget.get("value", ""), self.folder)
        if event in ("previous", "next") and kind == "pdfreader":
            widget["page"] = int(widget.get("page", 0)) + (1 if event == "next" else -1)
        return event

    def _computed(self, widget: dict):
        """Valeurs calculées à l'affichage : modèles de données et page PDF."""
        kind, model = widget["type"], widget.get(f"{widget['type']}DataModelId")
        if kind == "kpi" and model:
            widget["kpiValue"] = aggregate(self.data(model), widget.get("kpiField", ""), widget.get("kpiAggregation", "sum"))
        if kind == "chart" and model:
            widget["chartLabels"], widget["chartValues"] = series(
                self.data(model), widget.get("chartLabelField", ""), widget.get("chartValueField", ""))
        if kind == "pdfreader" and widget.get("value"):
            widget["image"], widget["page"], widget["pages"] = media.pdf_page(widget["value"], int(widget.get("page", 0)))

    def interface(self) -> dict:
        return next(i for i in self.app.data["interfaces"] if i["id"] == self.interface_id)

    def widgets(self) -> list[dict]:
        return self.interface()["widgets"]

    def set_text(self, name, value):
        for widget in self.widgets():
            if name in (widget["name"], widget["id"]):
                widget["text"] = str(value)

    def open(self, name):
        self.interface_id = next(i["id"] for i in self.app.data["interfaces"] if name in (i["id"], i["name"]))

    def _component_script(self, widget, event):
        """Scripts de composant d'un projet Python : def on_click(), def on_change()…"""
        source = (widget.get("script") or {}).get("source", "")
        if not source.strip():
            return
        if widget["id"] not in self.scripts:
            space = dict(self.space)
            exec(compile(source, widget["name"], "exec"), space)
            self.scripts[widget["id"]] = space
        handler = self.scripts[widget["id"]].get(f"on_{event}")
        if handler:
            handler()

    def dispatch(self, event: str, widget: dict):
        def run():
            name = self._native(event, widget)
            self._component_script(widget, name)
            self.app.emit(name, widget["name"])
            self.data.save()

        self._safe(run)

    def event(self, message: dict):
        with self.lock:
            self.error = ""
            by_id = {w["id"]: w for w in self.widgets()}
            for key, value in message.get("values", {}).items():
                if key in by_id:
                    by_id[key]["value" if by_id[key]["type"] in VALUED else "text"] = value
            widget = by_id.get(message.get("id"))
            if widget:
                self.dispatch(message.get("event", "click"), widget)

    def state(self) -> dict:
        with self.lock:
            if self.interface_id not in self.loaded:
                self.loaded.add(self.interface_id)
                for widget in list(self.widgets()):
                    self.dispatch("load", widget)
            widgets = [dict(w) for w in self.widgets() if w.get("visible", True)]
            panels = [(n, w) for n, w in enumerate(widgets) if w.get("panelScroll")]
            for n, widget in enumerate(widgets):
                widget.pop("script", None)
                widget.pop("videoSrc", None)  # lu par Python, inutile au client
                self._safe(lambda: self._computed(widget))
                if widget["type"] in ("table", "datatable"):
                    self._safe(lambda: widget.update(zip(("header", "cells"), grid(widget))))
                host = widget.get("hostId")
                if not host:
                    host = next((p["id"] for i, p in reversed(panels) if n > i
                                 and p["x"] <= widget["x"] < p["x"] + p["width"]
                                 and p["y"] <= widget["y"] < p["y"] + p["height"]), None)
                widget["parent"] = host if any(p["id"] == host for _, p in panels) else None
            return {"title": self.app.data.get("name", "BERKIOS"), "canvas": self.interface()["canvas"],
                    "widgets": widgets, "error": self.error, "tick": self.tick}


def aggregate(records: list, field: str, how: str) -> float:
    if how == "count":
        return len(records)
    numbers = []
    for record in records:
        try:
            numbers.append(float(str(record.get(field, "")).replace(",", ".")))
        except ValueError:
            pass
    if not numbers:
        return 0
    value = {"avg": lambda n: sum(n) / len(n), "min": min, "max": max}.get(how, sum)(numbers)
    return round(value, 2)


def series(records: list, label: str, value: str) -> tuple[list[str], list[float]]:
    """Somme des valeurs par libellé, dans l'ordre d'apparition."""
    groups: dict[str, list] = {}
    for record in records:
        groups.setdefault(str(record.get(label, "")), []).append(record)
    return list(groups), [aggregate(g, value, "sum") for g in groups.values()]


class Data:
    """Enregistrements des modèles : app.data_model("Ventes") renvoie une liste, enregistrée après chaque événement."""

    def __init__(self, project: dict, folder: Path):
        self.models = project.get("dataModels", [])
        self.file = folder / "data.json"
        saved = json.loads(self.file.read_text(encoding="utf-8")) if self.file.exists() else {}
        self.records = {m["id"]: saved.get(m["id"], [dict(r) for r in m.get("seed", [])]) for m in self.models}

    def __call__(self, name: str) -> list:
        model = next(m for m in self.models if name in (m["id"], m["name"]))
        return self.records[model["id"]]

    def save(self):
        if self.models:
            self.file.write_text(json.dumps(self.records, ensure_ascii=False), encoding="utf-8")


def make_server(runtime: Runtime, token: str) -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def _reply(self):
            body = json.dumps(runtime.state()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _allowed(self):
            if secrets.compare_digest(self.headers.get("X-Berkios-Token", "").encode(), token.encode()):
                return True
            self.send_error(403)
            return False

        def do_GET(self):
            if self._allowed():
                self._reply()

        def do_POST(self):
            if self._allowed():
                size = int(self.headers.get("Content-Length", 0))
                runtime.event(json.loads(self.rfile.read(size)))
                self._reply()

    return ThreadingHTTPServer(("127.0.0.1", 0), Handler)


def serve(project_file, watch_parent=True):
    token = secrets.token_urlsafe(24)
    server = make_server(Runtime(project_file), token)
    print(f"BERKIOS_READY {server.server_port} {token}", flush=True)
    if watch_parent:  # le moteur s'arrête quand la fenêtre se ferme
        threading.Thread(target=lambda: (sys.stdin.read(), server.shutdown()), daemon=True).start()
    server.serve_forever()
