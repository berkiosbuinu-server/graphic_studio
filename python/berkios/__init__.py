"""Accès Python aux composants d'un projet BERKIOS Studio (fichier .berkios.json)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

__version__ = "0.1.0"


class Component:
    """Un composant : ses propriétés se lisent et s'écrivent (text, x, y, width, height, visible…)."""

    def __init__(self, records: list[dict]):
        object.__setattr__(self, "_records", records)

    def __getattr__(self, key):
        try:
            return self._records[0][key]
        except KeyError:
            raise AttributeError(key) from None

    def __setattr__(self, key, value):
        for record in self._records:  # le projet garde une copie par interface et une active
            record[key] = value


class Project:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.data = json.loads(self.path.read_text(encoding="utf-8-sig"))
        self._handlers: dict[tuple[str, str], list] = {}

    def _records(self):
        for interface in self.data.get("interfaces", []):
            yield from interface.get("widgets", [])
        yield from self.data.get("widgets", [])

    @property
    def names(self) -> list[str]:
        return list(dict.fromkeys(w["name"] for w in self._records()))

    def __getitem__(self, name: str) -> Component:
        found = [w for w in self._records() if w["name"] == name]
        if not found:
            raise KeyError(f"Composant introuvable : {name}")
        first = found[0]["id"]
        return Component([w for w in found if w["id"] == first])

    def on(self, event: str, name: str):
        self[name]  # signale tout de suite un nom erroné

        def register(function):
            self._handlers.setdefault((event, name), []).append(function)
            return function

        return register

    def emit(self, event: str, name: str) -> None:
        for function in self._handlers.get((event, name), []):
            function(self[name])

    def save(self, path: str | Path | None = None) -> None:
        Path(path or self.path).write_text(json.dumps(self.data, ensure_ascii=False, indent=2), encoding="utf-8")


def load(path: str | Path) -> Project:
    return Project(path)


def init(project_file: str | Path) -> Path:
    """Crée pyCode/ à côté du projet sans écraser main.py."""
    project = load(project_file)
    folder = project.path.parent / "pyCode"
    folder.mkdir(exist_ok=True)
    (folder / "composants.py").write_text(f"COMPOSANTS = {project.names!r}\n", encoding="utf-8")
    main_file = folder / "main.py"
    if not main_file.exists():
        main_file.write_text(
            "from pathlib import Path\n\nimport berkios\n\n"
            f"app = berkios.load(Path(__file__).parent.parent / {project.path.name!r})\n"
            "print(app.names)\n",
            encoding="utf-8",
        )
    return folder


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 2 or args[0] != "init":
        print("Usage : berkios init <projet.berkios.json>")
        return 2
    print(init(args[1]))
    return 0
