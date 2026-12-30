from __future__ import annotations
import ast, json, os, re, sys
from pathlib import Path
from typing import Any

SUPPORTED = {"flet": "Flet", "pyside6": "PySide6"}
IGNORED = {".git", ".venv", "venv", "__pycache__", "node_modules", "dist", "build", ".pytest_cache"}

class ProjectError(ValueError): pass

def _read(path: Path) -> str:
    try: return path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError): return ""

def _dependencies(root: Path) -> list[str]:
    found=[]
    for name in ("pyproject.toml", "requirements.txt", "Pipfile", "setup.py"):
        p=root/name
        if not p.is_file(): continue
        content=_read(p)
        for dep in re.findall(r"(?im)^\s*['\"]?([A-Za-z][A-Za-z0-9_.-]+)(?:\[[^]]+\])?\s*(?:[<=>!~].*)?$", content):
            key=dep.lower().replace("-", "_")
            if key in {"flet", "pyside6", "pyqt6", "pyqt5"}: found.append(key)
    return sorted(set(found))

def _entrypoint(root: Path, files: list[Path]) -> str | None:
    for candidate in ("main.py", "app.py", "run.py", "__main__.py"):
        if (root/candidate).is_file(): return candidate
    for p in files:
        if p.name in {"main.py", "app.py", "run.py"}: return p.relative_to(root).as_posix()
    return files[0].relative_to(root).as_posix() if files else None

def _inspect_python(path: Path) -> dict[str, Any]:
    source=_read(path)
    result={"path": path.as_posix(), "parseable": True, "imports": [], "classes": [], "functions": [], "ui": []}
    try: tree=ast.parse(source, filename=str(path))
    except SyntaxError as exc:
        result.update(parseable=False, syntax_error={"line":exc.lineno,"message":exc.msg}); return result
    imports=set(); classes=[]; functions=[]; ui=set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import): imports.update(a.name.split('.')[0] for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module: imports.add(node.module.split('.')[0])
        elif isinstance(node, ast.ClassDef): classes.append({"name":node.name,"line":node.lineno,"bases":[ast.unparse(b) for b in node.bases]})
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            functions.append({"name":node.name,"line":node.lineno,"async":isinstance(node,ast.AsyncFunctionDef)})
        elif isinstance(node, ast.Call):
            try: expr=ast.unparse(node.func)
            except Exception: continue
            if any(k in expr.lower() for k in ("ft.", "page.", "qpushbutton", "qlineedit", "qtable", "qmainwindow", "qwidget", "qcombobox", "qlabel", "qdialog")):
                ui.add(expr)
    result.update(imports=sorted(imports),classes=classes,functions=functions,ui=sorted(ui))
    return result

def inspect_project(project_dir: str | Path) -> dict[str, Any]:
    root=Path(project_dir).expanduser().resolve()
    if not root.is_dir(): raise ProjectError(f"Dossier introuvable : {root}")
    pyfiles=[]
    for current, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in IGNORED and not d.startswith('.'))
        for filename in sorted(files):
            p=Path(current)/filename
            if p.suffix=='.py': pyfiles.append(p)
    modules=[]
    for p in pyfiles:
        item=_inspect_python(p)
        item['path']=p.relative_to(root).as_posix()
        modules.append(item)
    imports={i for m in modules for i in m['imports']}
    deps=_dependencies(root)
    frameworks=[]
    if 'flet' in imports or 'flet' in deps: frameworks.append('flet')
    if any(i.lower() in {'pyside6','pySide6'.lower()} for i in imports) or 'pyside6' in deps: frameworks.append('pyside6')
    entry=_entrypoint(root,pyfiles)
    return {"schema":"berkios.python.project/v1","project_name":root.name,"source_root":str(root),"frameworks":frameworks or ['python'],"entrypoint":entry,"python_files":len(pyfiles),"dependencies":deps,"modules":modules,"capabilities":{"source_editing":True,"static_ui_inspection":True,"run_in_terminal":True,"visual_designer_roundtrip":False},"warnings":["L'analyse est statique : aucun fichier Python n'est exécuté pendant l'import.","Les interfaces sont inventoriées, mais leur conversion en composants visuels BERKIOS n'est pas encore garantie."]}

def import_project(project_dir: str | Path, output_dir: str | Path | None = None) -> dict[str, Any]:
    root=Path(project_dir).expanduser().resolve()
    report=inspect_project(root)
    target=Path(output_dir).expanduser().resolve() if output_dir else root/".berkios"
    target.mkdir(parents=True,exist_ok=True)
    manifest={k:v for k,v in report.items() if k not in {"modules","source_root"}}
    manifest["source_root"]=".." if target.parent==root else str(root)
    manifest["imported_by"]="berkios_python"
    manifest["manifest_version"]=1
    (target/"project.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    (target/"analysis.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return {"output_dir":str(target),"manifest":str(target/"project.json"),"analysis":str(target/"analysis.json"),"project":manifest}

def validate_manifest(path: str | Path) -> dict[str, Any]:
    p=Path(path)
    if p.is_dir(): p=p/"project.json"
    data=json.loads(p.read_text(encoding="utf-8"))
    if data.get('schema')!='berkios.python.project/v1': raise ProjectError('Schéma BERKIOS Python inconnu.')
    if data.get('frameworks') is None or data.get('entrypoint') is None: raise ProjectError('Manifest incomplet : framework ou point d’entrée manquant.')
    return data

def run_project(project_dir: str | Path, args: list[str] | None = None) -> int:
    root=Path(project_dir).expanduser().resolve()
    report=inspect_project(root)
    entry=report.get('entrypoint')
    if not entry: raise ProjectError('Aucun fichier Python trouvé.')
    script=(root/entry).resolve()
    if root not in script.parents and script!=root: raise ProjectError('Point d’entrée hors du projet.')
    os.execv(sys.executable,[sys.executable,str(script),*(args or [])])
