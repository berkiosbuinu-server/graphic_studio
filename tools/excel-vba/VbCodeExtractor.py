#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
VbCodeExtractor.py  (v1.1.0)
============================
Extrait le code VBA, les UserForms (contrôles + propriétés) et la structure
Excel d'un classeur .xlsm / .xlsb / .xls, en vue de la reconstruction
dans BERKIOS GRAPHIC.

Prérequis (Windows 10/11 + Excel installé) :
    py -m pip install pywin32 openpyxl

Usage :
    py VbCodeExtractor.py "C:\\Chemin\\FACTURE.xlsm" --output "C:\\Exports\\FACTURE"

Sécurité :
    - Ouverture en lecture seule, macros désactivées (AutomationSecurity=3).
    - Aucune modification du classeur source.
    - Nécessite « Faire confiance au modèle d'objet du projet VBA »
      (Excel → Options → Centre de gestion de la confidentialité → Paramètres des macros).

Changements v1.1.0 :
    - Correction : « Object of type Decimal is not JSON serializable ».
      Les valeurs COM (Decimal, datetime, bytes, set, objets COM...) sont
      normalisées à la lecture (safe_attr) ET à l'écriture JSON (json_default).
    - Le bloc d'erreur fatale ne peut plus planter lors de l'écriture du manifest.
    - Le type réel des contrôles (CommandButton, TextBox...) est lu depuis le .frm.
"""

import argparse
import hashlib
import json
import platform
import re
import sys
import traceback
from datetime import date, datetime, time, timezone
from decimal import Decimal
from pathlib import Path

# ---------------------------------------------------------------------------
# Vérification des dépendances
# ---------------------------------------------------------------------------

try:
    import pythoncom
    import win32com.client as win32
except ImportError:
    print("ERREUR : pywin32 est requis. Installez-le avec :")
    print("    py -m pip install pywin32")
    sys.exit(1)

try:
    from openpyxl import load_workbook as openpyxl_load_workbook
except ImportError:
    print("AVERTISSEMENT : openpyxl non trouvé. L'extraction de la structure")
    print("Excel sera effectuée via COM (plus lente).")
    openpyxl_load_workbook = None

# ---------------------------------------------------------------------------
# Constantes VBA / Excel
# ---------------------------------------------------------------------------

VBE_COMP_TYPE_STANDARD = 1
VBE_COMP_TYPE_CLASS = 2
VBE_COMP_TYPE_FORM = 3
VBE_COMP_TYPE_DOCUMENT = 100

MSO_AUTOMATION_SECURITY_FORCE_DISABLE = 3

TOOL_VERSION = "1.1.0"

EVENT_NAMES = [
    "Click", "DblClick", "Change", "Enter", "Exit", "Initialize", "Terminate",
    "Activate", "Deactivate", "BeforeUpdate", "AfterUpdate", "GotFocus",
    "LostFocus", "KeyDown", "KeyPress", "KeyUp", "MouseDown", "MouseMove",
    "MouseUp", "Resize", "Scroll", "DropButtonClick", "Error",
]

RE_SHOW = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*Show\b", re.IGNORECASE)
RE_SUB_FUNC = re.compile(
    r"^\s*(Public\s+|Private\s+|Friend\s+)?(Sub|Function|Property\s+(Get|Let|Set))\s+"
    r"([A-Za-z_][A-Za-z0-9_]*)",
    re.IGNORECASE | re.MULTILINE,
)
RE_CALL = re.compile(
    r"^\s*(?:Call\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(|$)",
    re.IGNORECASE | re.MULTILINE,
)
# Ligne d'en-tête de contrôle dans un .frm :  Begin Forms.CommandButton.1 Bouton1
RE_FRM_CONTROL = re.compile(
    r"^\s*Begin\s+(?:[A-Za-z0-9_]+\.)?([A-Za-z0-9_]+?)(?:\.\d+)?\s+([A-Za-z_][A-Za-z0-9_]*)\s*$",
    re.MULTILINE,
)

VBA_KEYWORDS = {
    "if", "then", "else", "elseif", "end", "sub", "function", "dim", "set",
    "for", "next", "do", "loop", "while", "wend", "with", "select", "case",
    "on", "error", "goto", "exit", "call", "msgbox", "debug", "print",
    "private", "public", "option", "const", "static", "redim", "let",
    "resume", "unload", "load", "property", "get",
}

# ---------------------------------------------------------------------------
# Normalisation JSON  (cœur de la correction)
# ---------------------------------------------------------------------------


def normalize_value(val):
    """Convertit une valeur COM en type compatible JSON.

    - Decimal  -> int si entier, sinon float
    - datetime/date/time -> ISO 8601
    - bytes    -> hex
    - set/tuple/list -> list normalisée
    - dict     -> dict normalisé
    - autre objet non sérialisable -> str(val)
    """
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, Decimal):
        if val == val.to_integral_value():
            return int(val)
        return float(val)
    if isinstance(val, (datetime, date, time)):
        return val.isoformat()
    if isinstance(val, (bytes, bytearray)):
        return bytes(val).hex()
    if isinstance(val, dict):
        return {str(k): normalize_value(v) for k, v in val.items()}
    if isinstance(val, (list, tuple, set, frozenset)):
        return [normalize_value(v) for v in val]
    return str(val)


def json_default(obj):
    """Hook `default=` de json.dumps : filet de sécurité final."""
    return normalize_value(obj)


def dump_json(data) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False, default=json_default)


# ---------------------------------------------------------------------------
# Environnement
# ---------------------------------------------------------------------------


def check_environment():
    """Vérifie Python, Excel, et l'accès VBAProject. Retourne (issues, infos)."""
    issues = []
    infos = {}

    infos["python_arch"] = "64-bit" if sys.maxsize > 2 ** 32 else "32-bit"

    try:
        xl = win32.DispatchEx("Excel.Application")
        infos["excel_version"] = xl.Version
        xl.Quit()
    except Exception as e:
        issues.append(f"Excel introuvable ou inaccessible via COM : {e}")
        return issues, infos

    try:
        import winreg
        office_ver = str(infos.get("excel_version", "16.0")).split(".")[0]
        key_path = rf"Software\Microsoft\Office\{office_ver}.0\Excel\Security"
        try:
            key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path)
            access, _ = winreg.QueryValueEx(key, "AccessVBOM")
            winreg.CloseKey(key)
            if access != 1:
                issues.append(
                    "AccessVBOM est désactivé. Activez : Excel → Fichier → Options → "
                    "Centre de gestion de la confidentialité → Paramètres des macros → "
                    "« Faire confiance au modèle d'objet du projet VBA »."
                )
        except FileNotFoundError:
            issues.append(
                f"Clé registre AccessVBOM introuvable sous {key_path}. "
                "Vérifiez que le paramètre « Faire confiance au modèle d'objet "
                "du projet VBA » est activé."
            )
    except ImportError:
        issues.append("Module winreg indisponible (non-Windows ?).")

    return issues, infos


# ---------------------------------------------------------------------------
# Ouverture sécurisée du classeur
# ---------------------------------------------------------------------------


def open_workbook_safely(path: Path):
    """Ouvre le classeur en lecture seule, macros désactivées.

    Retourne (excel_app, workbook, old_security).
    L'appelant DOIT appeler close_workbook_safely().
    """
    pythoncom.CoInitialize()
    xl = win32.DispatchEx("Excel.Application")
    xl.Visible = False
    xl.DisplayAlerts = False
    xl.ScreenUpdating = False

    old_security = xl.AutomationSecurity
    xl.AutomationSecurity = MSO_AUTOMATION_SECURITY_FORCE_DISABLE

    try:
        wb = xl.Workbooks.Open(
            str(path),
            ReadOnly=True,
            UpdateLinks=0,
            IgnoreReadOnlyRecommended=True,
        )
        return xl, wb, old_security
    except Exception:
        try:
            xl.AutomationSecurity = old_security
            xl.Quit()
        except Exception:
            pass
        pythoncom.CoUninitialize()
        raise


def close_workbook_safely(xl, wb, old_security):
    """Ferme proprement Excel et restaure la sécurité."""
    try:
        if wb is not None:
            wb.Close(SaveChanges=False)
    except Exception:
        pass
    try:
        if xl is not None:
            if old_security is not None:
                xl.AutomationSecurity = old_security
            xl.Quit()
    except Exception:
        pass
    try:
        pythoncom.CoUninitialize()
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Utilitaires COM
# ---------------------------------------------------------------------------


def safe_attr(obj, attr, default=None):
    """Récupère un attribut COM en ignorant les erreurs, et le normalise."""
    try:
        val = getattr(obj, attr)
        if val is None:
            return default
        return normalize_value(val)
    except Exception:
        return default


def get_code(comp) -> str:
    """Retourne le code d'un composant VBA (chaîne vide si module vide)."""
    try:
        n = comp.CodeModule.CountOfLines
        if n <= 0:
            return ""
        return comp.CodeModule.Lines(1, n)
    except Exception:
        return ""


# ---------------------------------------------------------------------------
# Extraction VBA (modules)
# ---------------------------------------------------------------------------


def extract_vba_components(wb, output_dir: Path):
    """Exporte tous les composants VBA via VBComponent.Export()."""
    components = []
    vba_dir = output_dir / "vba"
    vba_dir.mkdir(parents=True, exist_ok=True)

    try:
        vbp = wb.VBProject
    except Exception as e:
        raise RuntimeError(
            f"Impossible d'accéder au projet VBA. Vérifiez AccessVBOM. Détail : {e}"
        )

    for comp in vbp.VBComponents:
        name = comp.Name
        comp_type = comp.Type

        if comp_type == VBE_COMP_TYPE_STANDARD:
            type_str, ext = "standard", ".bas"
        elif comp_type == VBE_COMP_TYPE_CLASS:
            type_str, ext = "class", ".cls"
        elif comp_type == VBE_COMP_TYPE_FORM:
            type_str, ext = "form", ".frm"
        elif comp_type == VBE_COMP_TYPE_DOCUMENT:
            type_str, ext = "document", ".cls"
        else:
            type_str, ext = "class", ".cls"

        file_path = vba_dir / f"{name}{ext}"
        try:
            comp.Export(str(file_path))
            file_rel = str(file_path.relative_to(output_dir))
        except Exception:
            file_rel = None

        procedures = parse_procedures(get_code(comp))

        components.append({
            "name": name,
            "type": type_str,
            "file": file_rel,
            "procedures": procedures,
        })

    return components


def parse_procedures(code: str):
    """Extrait les Sub/Function/Property et leurs appels (heuristique)."""
    procedures = []
    if not code:
        return procedures

    matches = list(RE_SUB_FUNC.finditer(code))
    for i, m in enumerate(matches):
        is_public = not (m.group(1) and "private" in m.group(1).lower())
        kind_raw = m.group(2).lower()
        name = m.group(4)

        if kind_raw.startswith("sub"):
            kind = "Sub"
        elif kind_raw.startswith("function"):
            kind = "Function"
        else:
            kind = "Property"

        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(code)
        body = code[start:end]

        shows = RE_SHOW.findall(body)
        shows_userform = shows[0] if shows else None

        calls = []
        for cm in RE_CALL.finditer(body):
            callee = cm.group(1)
            if callee.lower() not in VBA_KEYWORDS:
                calls.append(callee)

        procedures.append({
            "name": name,
            "kind": kind,
            "is_public": is_public,
            "calls": list(dict.fromkeys(calls)),
            "shows_userform": shows_userform,
        })

    return procedures


# ---------------------------------------------------------------------------
# Extraction UserForms (contrôles + propriétés)
# ---------------------------------------------------------------------------


def read_control_types_from_frm(frm_path: Path) -> dict:
    """Lit le .frm exporté et retourne {nom_contrôle: type} (ex. CommandButton)."""
    types = {}
    try:
        text = frm_path.read_text(encoding="cp1252", errors="replace")
    except Exception:
        return types
    for m in RE_FRM_CONTROL.finditer(text):
        types[m.group(2)] = m.group(1)
    return types


def extract_userforms(wb, output_dir: Path):
    """Extrait les UserForms et leurs contrôles depuis VBProject."""
    forms = []
    uf_dir = output_dir / "userforms"
    uf_dir.mkdir(parents=True, exist_ok=True)

    try:
        vbp = wb.VBProject
    except Exception:
        return forms

    for comp in vbp.VBComponents:
        if comp.Type != VBE_COMP_TYPE_FORM:
            continue

        form_name = comp.Name
        form_info = {
            "name": form_name,
            "frm_file": None,
            "frx_file": None,
            "caption": "",
            "width": 0,
            "height": 0,
            "controls": [],
        }

        frm_path = uf_dir / f"{form_name}.frm"
        frx_path = uf_dir / f"{form_name}.frx"
        try:
            comp.Export(str(frm_path))
            form_info["frm_file"] = str(frm_path.relative_to(output_dir))
        except Exception:
            pass

        if frx_path.exists():
            form_info["frx_file"] = str(frx_path.relative_to(output_dir))

        ctrl_types = read_control_types_from_frm(frm_path) if frm_path.exists() else {}

        try:
            designer = comp.Designer
            form_info["caption"] = safe_attr(designer, "Caption", "")
            form_info["width"] = safe_attr(designer, "Width", 0)
            form_info["height"] = safe_attr(designer, "Height", 0)
        except Exception:
            pass

        code = get_code(comp)

        try:
            for ctrl in comp.Designer.Controls:
                name = safe_attr(ctrl, "Name", "")
                ctrl_info = {
                    "name": name,
                    "type": ctrl_types.get(name, type(ctrl).__name__),
                    "caption": safe_attr(ctrl, "Caption", ""),
                    "left": safe_attr(ctrl, "Left", 0),
                    "top": safe_attr(ctrl, "Top", 0),
                    "width": safe_attr(ctrl, "Width", 0),
                    "height": safe_attr(ctrl, "Height", 0),
                    "font_name": safe_attr(ctrl, "FontName", ""),
                    "font_size": safe_attr(ctrl, "FontSize", 0),
                    "back_color": safe_attr(ctrl, "BackColor", None),
                    "fore_color": safe_attr(ctrl, "ForeColor", None),
                    "enabled": safe_attr(ctrl, "Enabled", True),
                    "visible": safe_attr(ctrl, "Visible", True),
                    "tab_index": safe_attr(ctrl, "TabIndex", 0),
                    "control_tip": safe_attr(ctrl, "ControlTipText", ""),
                    "extra": {},
                    "events": [],
                }

                for prop in ("RowSource", "ColumnCount", "BoundColumn",
                             "List", "ListIndex", "Value", "Text"):
                    val = safe_attr(ctrl, prop, None)  # déjà normalisé
                    if val is not None:
                        ctrl_info["extra"][prop] = val

                if code and name:
                    for ev in EVENT_NAMES:
                        pattern = re.compile(
                            rf"\bSub\s+{re.escape(name)}_{re.escape(ev)}\s*\(",
                            re.IGNORECASE,
                        )
                        if pattern.search(code):
                            ctrl_info["events"].append(ev)

                form_info["controls"].append(ctrl_info)
        except Exception:
            pass

        forms.append(form_info)

    return forms


# ---------------------------------------------------------------------------
# Détection du point d'entrée
# ---------------------------------------------------------------------------


def detect_entrypoint(vba_components, userforms):
    """Heuristique de détection du UserForm affiché au démarrage."""
    proc_index = {}
    for comp in vba_components:
        for proc in comp.get("procedures", []):
            proc_index[proc["name"]] = {"component": comp["name"], "proc": proc}

    candidates = []
    form_names = {f["name"] for f in userforms}

    def find_shows(proc_name, depth=0, visited=None):
        if visited is None:
            visited = set()
        if proc_name in visited or depth > 3:
            return []
        visited.add(proc_name)

        info = proc_index.get(proc_name)
        if not info:
            return []

        proc = info["proc"]
        shows = []
        if proc.get("shows_userform") in form_names:
            shows.append(proc["shows_userform"])
        for callee in proc.get("calls", []):
            shows.extend(find_shows(callee, depth + 1, visited))
        return shows

    startup_candidates = [
        p for p in ("Workbook_Open", "Auto_Open", "Workbook_Activate")
        if p in proc_index
    ]

    for comp in vba_components:
        if comp["name"] == "ThisWorkbook":
            for proc in comp.get("procedures", []):
                if proc["name"] not in startup_candidates and proc.get("shows_userform"):
                    startup_candidates.append(proc["name"])

    seen_forms = set()
    for start_proc in startup_candidates:
        info = proc_index.get(start_proc)
        if not info:
            continue

        direct_show = info["proc"].get("shows_userform")
        if direct_show in form_names and direct_show not in seen_forms:
            seen_forms.add(direct_show)
            candidates.append({
                "userform": direct_show,
                "call_path": [f"{info['component']}.{start_proc}", f"{direct_show}.Show"],
                "score": 0.95,
                "reason": f"Appel direct .Show depuis {start_proc}",
            })

        for form in find_shows(start_proc):
            if form not in seen_forms:
                seen_forms.add(form)
                candidates.append({
                    "userform": form,
                    "call_path": [f"{info['component']}.{start_proc}", f"{form}.Show"],
                    "score": 0.7,
                    "reason": f"Appel indirect détecté depuis {start_proc}",
                })

    candidates.sort(key=lambda c: c["score"], reverse=True)

    if not candidates:
        for f in userforms:
            candidates.append({
                "userform": f["name"],
                "call_path": [],
                "score": 0.2,
                "reason": "Aucun appel détecté depuis Workbook_Open ; formulaire listé par défaut",
            })
        confidence = "low" if candidates else "none"
    elif len(candidates) == 1 and candidates[0]["score"] >= 0.9:
        confidence = "high"
    elif candidates[0]["score"] >= 0.7:
        confidence = "medium"
    else:
        confidence = "low"

    return {"candidates": candidates[:5], "confidence": confidence}


# ---------------------------------------------------------------------------
# Extraction structure Excel
# ---------------------------------------------------------------------------


def extract_excel_structure(path: Path, wb=None):
    """Extrait feuilles et noms définis via openpyxl (ou COM en fallback)."""
    result = {"sheets": [], "defined_names": []}

    if openpyxl_load_workbook is not None:
        try:
            wb_ox = openpyxl_load_workbook(str(path), data_only=True)
            for ws in wb_ox.worksheets:
                visible = {"hidden": "hidden", "veryHidden": "very_hidden"}.get(
                    ws.sheet_state, "visible")
                result["sheets"].append({
                    "name": ws.title,
                    "codename": "",
                    "visible": visible,
                    "used_range": ws.dimensions or "",
                })

            for name, defn in wb_ox.defined_names.items():
                result["defined_names"].append({
                    "name": name,
                    "refers_to": normalize_value(defn.value),
                    "visible": not getattr(defn, "hidden", False),
                })
            wb_ox.close()
            return result
        except Exception:
            result = {"sheets": [], "defined_names": []}  # fallback COM

    if wb is None:
        return result

    try:
        for ws in wb.Worksheets:
            vis = ws.Visible
            visible = "hidden" if vis == 0 else "very_hidden" if vis == 2 else "visible"
            try:
                used = ws.UsedRange.Address
            except Exception:
                used = ""
            result["sheets"].append({
                "name": ws.Name,
                "codename": safe_attr(ws, "CodeName", ""),
                "visible": visible,
                "used_range": used,
            })

        for nm in wb.Names:
            result["defined_names"].append({
                "name": nm.Name,
                "refers_to": safe_attr(nm, "RefersTo", ""),
                "visible": safe_attr(nm, "Visible", True),
            })
    except Exception:
        pass

    return result


# ---------------------------------------------------------------------------
# Génération du rapport
# ---------------------------------------------------------------------------


def generate_markdown_report(manifest: dict, output_dir: Path):
    """Génère un rapport.md lisible par un humain."""
    lines = []
    lines.append(f"# Rapport d'extraction — {manifest['source']['filename']}")
    lines.append("")
    lines.append(f"- **Date** : {manifest['meta']['extracted_at']}")
    lines.append(f"- **Mode** : {manifest['meta']['extraction_mode']}")
    lines.append(f"- **Fichier** : `{manifest['source']['path']}`")
    lines.append(f"- **SHA256** : `{manifest['source']['sha256']}`")
    lines.append("")

    ep = manifest.get("entrypoint", {})
    lines.append("## Point d'entrée probable")
    lines.append("")
    if ep.get("candidates"):
        lines.append(f"**Confiance** : {ep['confidence']}")
        lines.append("")
        for c in ep["candidates"]:
            path_str = " → ".join(c["call_path"]) if c["call_path"] else "(aucun chemin)"
            lines.append(f"- **{c['userform']}** (score {c['score']:.2f}) : {c['reason']}")
            lines.append(f"  - Chemin : `{path_str}`")
    else:
        lines.append("Aucun candidat identifié.")
    lines.append("")

    lines.append("## Composants VBA")
    lines.append("")
    for comp in manifest.get("vba", {}).get("components", []):
        lines.append(f"### {comp['name']} ({comp['type']})")
        if comp.get("file"):
            lines.append(f"Fichier : `{comp['file']}`")
        for proc in comp.get("procedures", []):
            pub = "Public" if proc.get("is_public") else "Private"
            shows = f" → **{proc['shows_userform']}.Show**" if proc.get("shows_userform") else ""
            lines.append(f"- `{proc['kind']} {proc['name']}` ({pub}){shows}")
        lines.append("")

    lines.append("## UserForms")
    lines.append("")
    for form in manifest.get("userforms", {}).get("forms", []):
        lines.append(f"### {form['name']}")
        lines.append(f"- Caption : `{form.get('caption', '')}`")
        lines.append(f"- Taille : {form.get('width', 0)} × {form.get('height', 0)}")
        lines.append(f"- Contrôles : {len(form.get('controls', []))}")
        for ctrl in form.get("controls", []):
            evts = ", ".join(ctrl.get("events", []))
            lines.append(
                f"  - `{ctrl['type']}` **{ctrl['name']}** "
                f"({ctrl['width']}×{ctrl['height']} @ {ctrl['left']},{ctrl['top']})"
                + (f" — événements : {evts}" if evts else "")
            )
        lines.append("")

    lines.append("## Structure Excel")
    lines.append("")
    for sh in manifest.get("excel", {}).get("sheets", []):
        lines.append(f"- Feuille **{sh['name']}** ({sh['visible']}) — {sh.get('used_range', '')}")
    lines.append("")

    lines.append("## Rapport d'extraction")
    lines.append("")
    ext = manifest.get("extraction_report", {})
    if ext.get("extracted"):
        lines.append("### Éléments extraits")
        for e in ext["extracted"]:
            lines.append(f"- {e}")
        lines.append("")
    if ext.get("pending_analysis"):
        lines.append("### À analyser manuellement")
        for p in ext["pending_analysis"]:
            lines.append(f"- **{p['item']}** : {p['reason']}")
        lines.append("")
    if ext.get("warnings"):
        lines.append("### Avertissements")
        for w in ext["warnings"]:
            lines.append(f"- {w}")
        lines.append("")

    (output_dir / "rapport.md").write_text("\n".join(lines), encoding="utf-8")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def write_manifest(manifest: dict, output_dir: Path) -> Path:
    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(dump_json(manifest), encoding="utf-8")
    return manifest_path


def main():
    parser = argparse.ArgumentParser(
        description="Extrait le code VBA, les UserForms et la structure Excel "
                    "d'un classeur .xlsm/.xlsb/.xls."
    )
    parser.add_argument("source", type=str, help="Chemin du classeur à analyser")
    parser.add_argument(
        "--output", "-o", type=str, default=None,
        help="Dossier de sortie (défaut : <dossier du classeur>/<nom>_extraction)"
    )
    args = parser.parse_args()

    source_path = Path(args.source).resolve()
    if not source_path.exists():
        print(f"ERREUR : le fichier '{source_path}' n'existe pas.")
        sys.exit(1)

    ext = source_path.suffix.lower()
    if ext not in (".xlsm", ".xlsb", ".xls"):
        print(f"ERREUR : format '{ext}' non supporté. Utilisez .xlsm, .xlsb ou .xls.")
        sys.exit(1)

    if args.output:
        output_dir = Path(args.output).resolve()
    else:
        output_dir = source_path.parent / f"{source_path.stem}_extraction"
    output_dir.mkdir(parents=True, exist_ok=True)

    print("[1/6] Vérification de l'environnement…")
    issues, env_infos = check_environment()
    if issues:
        print("\n⚠️  Problèmes détectés :")
        for iss in issues:
            print(f"   - {iss}")
        print("\nL'extraction ne peut pas continuer sans ces prérequis.")
        sys.exit(1)

    print(f"   Excel {env_infos.get('excel_version', '?')} — "
          f"Python {env_infos.get('python_arch', '?')}")

    manifest = {
        "meta": {
            "tool": "VbCodeExtractor.py",
            "tool_version": TOOL_VERSION,
            "extracted_at": datetime.now(timezone.utc).isoformat(),
            "host_os": f"{platform.system()} {platform.release()}",
            "python_version": platform.python_version(),
            "excel_version": env_infos.get("excel_version", ""),
            "extraction_mode": "full",
        },
        "source": {
            "path": str(source_path),
            "filename": source_path.name,
            "size_bytes": source_path.stat().st_size,
            "sha256": file_sha256(source_path),
            "format": ext,
        },
        "entrypoint": {"candidates": [], "confidence": "none"},
        "vba": {"components": []},
        "userforms": {"forms": []},
        "excel": {"sheets": [], "defined_names": []},
        "extraction_report": {
            "extracted": [],
            "pending_analysis": [],
            "warnings": [],
        },
    }

    xl = wb = old_sec = None
    try:
        print("[2/6] Ouverture sécurisée du classeur (lecture seule, macros désactivées)…")
        xl, wb, old_sec = open_workbook_safely(source_path)

        print("[3/6] Extraction de la structure Excel…")
        try:
            manifest["excel"] = extract_excel_structure(source_path, wb)
            manifest["extraction_report"]["extracted"].append(
                f"Structure Excel ({len(manifest['excel']['sheets'])} feuilles, "
                f"{len(manifest['excel']['defined_names'])} noms définis)"
            )
        except Exception as e:
            manifest["extraction_report"]["warnings"].append(
                f"Extraction structure Excel partielle : {e}"
            )

        print("[4/6] Extraction des modules VBA…")
        try:
            manifest["vba"]["components"] = extract_vba_components(wb, output_dir)
            manifest["extraction_report"]["extracted"].append(
                f"Modules VBA ({len(manifest['vba']['components'])} composants exportés)"
            )
        except Exception as e:
            manifest["extraction_report"]["warnings"].append(
                f"Extraction VBA échouée : {e}"
            )
            manifest["meta"]["extraction_mode"] = "partial"

        print("[5/6] Extraction des UserForms et de leurs contrôles…")
        try:
            manifest["userforms"]["forms"] = extract_userforms(wb, output_dir)
            n_forms = len(manifest["userforms"]["forms"])
            n_ctrl = sum(len(f.get("controls", [])) for f in manifest["userforms"]["forms"])
            manifest["extraction_report"]["extracted"].append(
                f"UserForms ({n_forms} formulaires, {n_ctrl} contrôles)"
            )
        except Exception as e:
            manifest["extraction_report"]["warnings"].append(
                f"Extraction UserForms échouée : {e}"
            )
            manifest["meta"]["extraction_mode"] = "partial"

        print("[6/6] Détection du point d'entrée…")
        try:
            manifest["entrypoint"] = detect_entrypoint(
                manifest["vba"]["components"],
                manifest["userforms"]["forms"],
            )
            if manifest["entrypoint"]["candidates"]:
                best = manifest["entrypoint"]["candidates"][0]
                manifest["extraction_report"]["extracted"].append(
                    f"Point d'entrée probable : {best['userform']} "
                    f"(score {best['score']:.2f})"
                )
            else:
                manifest["extraction_report"]["pending_analysis"].append({
                    "item": "Point d'entrée",
                    "reason": "Aucun appel de UserForm détecté depuis les procédures "
                              "de démarrage (Workbook_Open, Auto_Open, etc.).",
                })
        except Exception as e:
            manifest["extraction_report"]["warnings"].append(
                f"Détection du point d'entrée échouée : {e}"
            )

        if not manifest["userforms"]["forms"]:
            manifest["extraction_report"]["pending_analysis"].append({
                "item": "UserForms",
                "reason": "Aucun UserForm trouvé dans le projet VBA.",
            })
        if not manifest["vba"]["components"]:
            manifest["extraction_report"]["pending_analysis"].append({
                "item": "Code VBA",
                "reason": "Aucun module VBA n'a pu être exporté.",
            })

        manifest_path = write_manifest(manifest, output_dir)
        print(f"\n✅ Manifeste écrit : {manifest_path}")

        generate_markdown_report(manifest, output_dir)
        print(f"✅ Rapport écrit  : {output_dir / 'rapport.md'}")

        print("\n--- Résumé ---")
        print(f"Composants VBA : {len(manifest['vba']['components'])}")
        print(f"UserForms      : {len(manifest['userforms']['forms'])}")
        print(f"Feuilles       : {len(manifest['excel']['sheets'])}")
        print(f"Mode           : {manifest['meta']['extraction_mode']}")
        if manifest["entrypoint"]["candidates"]:
            print(f"Point d'entrée : {manifest['entrypoint']['candidates'][0]['userform']} "
                  f"({manifest['entrypoint']['confidence']})")

    except Exception as e:
        print(f"\n❌ ERREUR FATALE : {e}")
        traceback.print_exc()
        manifest["meta"]["extraction_mode"] = "failed"
        manifest["extraction_report"]["warnings"].append(f"Erreur fatale : {e}")
        try:
            write_manifest(manifest, output_dir)
        except Exception as e2:
            print(f"(Impossible d'écrire le manifest d'erreur : {e2})")
        sys.exit(1)

    finally:
        close_workbook_safely(xl, wb, old_sec)


if __name__ == "__main__":
    main()
