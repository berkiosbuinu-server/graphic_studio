from __future__ import annotations

import argparse
import ast
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import berkios

from .media import REQUIRES
from .runtime import SUPPORTED, serve

CLIENT = Path(__file__).parent / "client" / "main.dart"
HOSTS = {"windows": "win32", "linux": "linux", "macos": "darwin"}


def _run(command, cwd=None):
    print(">", " ".join(map(str, command)))
    subprocess.run(command, cwd=cwd, check=True)


def _imports(code: str) -> set[str]:
    names = set()
    for node in ast.walk(ast.parse(code)):
        if isinstance(node, ast.Import):
            names.update(a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            names.add(node.module)
    return names


def _flutter_project(folder: Path, platform: str) -> str:
    flutter = shutil.which("flutter")
    if not flutter:
        sys.exit("Flutter est introuvable dans le PATH.")
    _run([flutter, "create", f"--platforms={platform}", "--project-name", "berkios_app", str(folder)])
    shutil.copy(CLIENT, folder / "lib" / "main.dart")
    shutil.rmtree(folder / "test", ignore_errors=True)
    return flutter


def build(project_file: Path, platform: str, output: Path):
    if not sys.platform.startswith(HOSTS[platform]):
        sys.exit(f"La cible {platform} doit être compilée sur {platform}.")
    app = berkios.load(project_file)
    unsupported = sorted({w["type"] for i in app.data["interfaces"] for w in i["widgets"]} - SUPPORTED)
    if unsupported:
        sys.exit("Composants non pris en charge pour l'instant : " + ", ".join(unsupported))
    output = output.resolve()
    types = {w["type"] for i in app.data["interfaces"] for w in i["widgets"]}
    missing = sorted({REQUIRES[t][1] for t in types & REQUIRES.keys() if not importlib.util.find_spec(REQUIRES[t][0])})
    if missing:
        sys.exit("Installez d'abord : pip install " + " ".join(missing))
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        payload = work / "app"
        (payload / "pyCode").mkdir(parents=True)
        shutil.copy(project_file, payload / project_file.name)  # même nom : main.py peut le recharger
        source = project_file.parent / "pyCode"
        if source.is_dir():
            shutil.copytree(source, payload / "pyCode", dirs_exist_ok=True)
        launcher = work / "launcher.py"
        launcher.write_text(
            "import sys\nfrom pathlib import Path\nfrom berkios_installer.runtime import serve\n"
            f"serve(Path(sys._MEIPASS) / 'app' / {project_file.name!r})\n", encoding="utf-8")
        # Les imports de main.py ne sont pas visibles par PyInstaller : on les déclare.
        codes = [p.read_text(encoding="utf-8-sig") for p in (payload / "pyCode").rglob("*.py")]
        codes += [app.data.get("pyCode", "")]
        codes += [(w.get("script") or {}).get("source", "") for i in app.data["interfaces"] for w in i["widgets"]]
        hidden = [a for name in sorted(set().union(*map(_imports, codes))) for a in ("--hidden-import", name)]
        _run([sys.executable, "-m", "PyInstaller", "--onedir", "--noconfirm", "--name", "berkios_backend",
              "--add-data", f"{payload}{os.pathsep}app", *hidden, str(launcher)], cwd=work)
        client = work / "client"
        flutter = _flutter_project(client, platform)
        _run([flutter, "build", platform, "--release"], cwd=client)
        if platform == "macos":
            bundle = next((client / "build/macos/Build/Products/Release").glob("*.app"))
            target, result = bundle / "Contents/MacOS/backend", bundle
        else:
            pattern = "build/windows/*/runner/Release" if platform == "windows" else "build/linux/*/release/bundle"
            result = next(client.glob(pattern))
            target = result / "backend"
        shutil.copytree(work / "dist" / "berkios_backend", target, symlinks=True)
        destination = output / (result.name if platform == "macos" else platform)
        shutil.copytree(result, destination, dirs_exist_ok=True, symlinks=True)
    print(f"Application créée : {destination}")


def main(argv=None):
    parser = argparse.ArgumentParser(prog="berkios-installer")
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("serve", help="lancer le moteur Python seul")
    run.add_argument("project", type=Path)
    make = commands.add_parser("build", help="créer l'application de bureau")
    make.add_argument("platform", choices=HOSTS)
    make.add_argument("project", type=Path)
    make.add_argument("-o", "--output", type=Path, default=Path("dist"))
    args = parser.parse_args(argv)
    if args.command == "serve":
        serve(args.project, watch_parent=False)
    else:
        build(args.project.resolve(), args.platform, args.output)
