from __future__ import annotations

import argparse
import ast
import importlib.util
import base64
import re
import struct
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import berkios

from .media import REQUIRES
from .runtime import SUPPORTED, python_source, serve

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
    shutil.copy(CLIENT.with_name("berkios_adaptator.dart"), folder / "lib" / "berkios_adaptator.dart")
    shutil.rmtree(folder / "test", ignore_errors=True)
    return flutter


DEFAULT_ICON = Path(__file__).parent / "default_icon.png"  # icône BERKIOS (256 px)


def window_size(data: dict) -> tuple[int, int]:
    """Taille de la conception : le canevas de l'interface principale."""
    wanted = data.get("mainInterfaceId") or data.get("activeInterfaceId")
    interfaces = data["interfaces"]
    canvas = next((i for i in interfaces if i["id"] == wanted), interfaces[0])["canvas"]
    return int(canvas.get("width") or 800), int(canvas.get("height") or 600)


def icon_png(data: dict) -> bytes:
    """Icône du projet (PNG de 256 px au plus, préparée par le Studio), sinon celle de BERKIOS."""
    prefix, _, encoded = str(data.get("icon") or "").partition(",")
    if prefix == "data:image/png;base64":
        png = base64.b64decode(encoded)
        if png[:8] == b"\x89PNG\r\n\x1a\n" and max(struct.unpack(">II", png[16:24])) <= 256:
            return png
    return DEFAULT_ICON.read_bytes()


def ico(png: bytes) -> bytes:
    width, height = struct.unpack(">II", png[16:24])
    return struct.pack("<HHHBBBBHHII", 0, 1, 1, width % 256, height % 256, 0, 0, 1, 32, len(png), 22) + png


def _patch(file: Path, pattern: str, replacement: str):
    text, count = re.subn(pattern, lambda m: m.expand(replacement), file.read_text(encoding="utf-8"), count=1)
    if not count:
        sys.exit(f"Modèle Flutter non reconnu ({file.name}) : la taille de la fenêtre ne peut pas être appliquée.")
    file.write_text(text, encoding="utf-8")


def customize(client: Path, platform: str, data: dict):
    """Donne à la fenêtre la taille de la conception et l'icône de l'application."""
    width, height = window_size(data)
    png = icon_png(data)
    if platform == "windows":
        _patch(client / "windows/runner/main.cpp", r"size\(\d+, \d+\);", f"size({width}, {height});")
        # La taille demandée est celle de la zone de dessin : on ajoute barre de titre et bordures.
        window = client / "windows/runner/win32_window.cpp"
        _patch(window, r"([ \t]*)HWND window = CreateWindow\(",
               r"\1RECT frame{0, 0, Scale(size.width, scale_factor), Scale(size.height, scale_factor)};" "\n"
               r"\1AdjustWindowRectExForDpi(&frame, WS_OVERLAPPEDWINDOW, FALSE, 0, dpi);" "\n"
               r"\1HWND window = CreateWindow(")
        _patch(window, r"Scale\(size\.width, scale_factor\), Scale\(size\.height, scale_factor\),(?!\s*\})",
               "frame.right - frame.left, frame.bottom - frame.top,")
        (client / "windows/runner/resources/app_icon.ico").write_bytes(ico(png))
    elif platform == "linux":
        runner = next(p for p in (client / "linux/runner/my_application.cc", client / "linux/my_application.cc") if p.exists())
        _patch(runner, r"([ \t]*)gtk_window_set_default_size\(window, \d+, \d+\);",
               rf"\1gtk_window_set_default_size(window, {width}, {height});" "\n"
               r'\1g_autofree gchar* exe = g_file_read_link("/proc/self/exe", nullptr);' "\n"
               r"\1g_autofree gchar* folder = g_path_get_dirname(exe);" "\n"
               r'\1g_autofree gchar* icon = g_build_filename(folder, "app_icon.png", nullptr);' "\n"
               r"\1gtk_window_set_icon_from_file(window, icon, nullptr);")
    else:
        _patch(client / "macos/Runner/MainFlutterWindow.swift", r"([ \t]*)self\.setFrame\(windowFrame, display: true\)",
               rf"\1self.setFrame(windowFrame, display: true)" "\n" rf"\1self.setContentSize(NSSize(width: {width}, height: {height}))")
        icons = client / "macos/Runner/Assets.xcassets/AppIcon.appiconset"
        source = client / "app_icon.png"
        source.write_bytes(png)
        for side in (16, 32, 64, 128, 256, 512, 1024):
            _run(["sips", "-z", str(side), str(side), str(source), "--out", str(icons / f"app_icon_{side}.png")])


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
        codes += [(app.data.get("application") or {}).get("source", "")]
        codes += [s.get("source", "") for s in [(i.get("script") or {}) for i in app.data["interfaces"]] + app.data.get("modules", [])]
        codes = [python_source(c) for c in codes]
        hidden = [a for name in sorted(set().union(*map(_imports, codes))) for a in ("--hidden-import", name)]
        _run([sys.executable, "-m", "PyInstaller", "--onedir", "--noconfirm", "--name", "berkios_backend",
              "--add-data", f"{payload}{os.pathsep}app", *hidden, str(launcher)], cwd=work)
        client = work / "client"
        flutter = _flutter_project(client, platform)
        customize(client, platform, app.data)
        _run([flutter, "build", platform, "--release"], cwd=client)
        if platform == "macos":
            bundle = next((client / "build/macos/Build/Products/Release").glob("*.app"))
            target, result = bundle / "Contents/MacOS/backend", bundle
        else:
            pattern = "build/windows/*/runner/Release" if platform == "windows" else "build/linux/*/release/bundle"
            result = next(client.glob(pattern))
            target = result / "backend"
        if platform == "linux":
            (result / "app_icon.png").write_bytes(icon_png(app.data))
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
