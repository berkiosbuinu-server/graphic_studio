#!/usr/bin/env python3
"""BERKIOS SETUP project configuration compiler (.bksetup)."""
from __future__ import annotations
import argparse, json, re, sys
from pathlib import Path

APP_ID = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{2,127}$")
VERSION = re.compile(r"^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$")
EXT = re.compile(r"^\.[A-Za-z0-9][A-Za-z0-9._-]{0,15}$")

class ConfigError(ValueError): pass

def load_config(path: Path) -> dict:
    path = path.resolve()
    try: cfg = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc: raise ConfigError(f"Impossible de lire le fichier JSON : {exc}")
    if not isinstance(cfg, dict) or cfg.get("format") != "BERKIOS_SETUP_PROJECT":
        raise ConfigError("Format invalide : format doit être BERKIOS_SETUP_PROJECT.")
    if cfg.get("configVersion") != "1.0": raise ConfigError("configVersion doit être 1.0.")
    app = cfg.get("application")
    if not isinstance(app, dict): raise ConfigError("Section application manquante.")
    for key in ("name", "id", "version", "publisher", "source"):
        if not isinstance(app.get(key), str) or not app[key].strip(): raise ConfigError(f"application.{key} est obligatoire.")
    if not APP_ID.fullmatch(app["id"]): raise ConfigError("Identifiant invalide. Exemple : com.berkios.monapp")
    if not VERSION.fullmatch(app["version"]): raise ConfigError("Version invalide. Utilisez MAJEUR.MINEUR.CORRECTIF, ex. 1.2.0")
    target = app.get("target", "windows-x64")
    if target not in ("windows-x64", "windows-x86", "windows-arm64"): raise ConfigError("Architecture non prise en charge.")
    source = Path(app["source"]).expanduser()
    if not source.is_absolute(): source = (path.parent / source).resolve()
    app["source"] = str(source)
    if not source.exists(): raise ConfigError(f"Source introuvable : {source}")
    if cfg.get("graphic", {}).get("enabled"):
        root = Path(cfg.get("graphic", {}).get("root", "")).expanduser()
        if not root.is_absolute(): root = (path.parent / root).resolve()
        cfg["graphic"]["root"] = str(root)
        if not (root / "bridge" / "engines" / "native" / "index.mjs").is_file(): raise ConfigError("Racine BERKIOS GRAPHIC invalide : bridge/engines/native/index.mjs introuvable.")
        if source.suffix.lower() not in (".berkios", ".json", ".bk"): raise ConfigError("Une source GRAPHIC doit être .berkios, .berkios.json, .json ou .bk.")
    elif not source.is_dir(): raise ConfigError("En mode dossier, application.source doit désigner un dossier.")
    options = cfg.get("installer", {})
    if not isinstance(options, dict): raise ConfigError("installer doit être un objet JSON.")
    scope = options.get("scope", "user")
    if scope not in ("user", "machine"): raise ConfigError("installer.scope doit être user ou machine.")
    for key in ("desktopShortcut", "startMenuShortcut", "createUninstaller"):
        if key in options and not isinstance(options[key], bool): raise ConfigError(f"installer.{key} doit être booléen.")
    prereqs = cfg.get("prerequisites", [])
    if not isinstance(prereqs, list): raise ConfigError("prerequisites doit être une liste.")
    for p in prereqs:
        if not isinstance(p, dict) or not p.get("name") or not p.get("check"):
            raise ConfigError("Chaque prérequis doit contenir name et check.")
        if p["check"] not in ("file", "command"):
            raise ConfigError("Type de prérequis inconnu : utilisez file ou command.")
        value = p.get("value", p.get("command", ""))
        if not isinstance(value, str) or not value.strip():
            raise ConfigError(f"Le prérequis {p['name']} doit déclarer value (chemin ou commande à détecter).")
        installer = p.get("installer", "")
        if installer:
            if not isinstance(installer, str) or Path(installer).is_absolute() or ".." in Path(installer).parts or ":" in installer:
                raise ConfigError(f"Chemin d'installateur non sécurisé pour {p['name']}. Utilisez un chemin relatif au dossier de l'application.")
            if Path(installer).suffix.lower() != ".exe":
                raise ConfigError(f"L'installateur inclus de {p['name']} doit être un fichier .exe.")
        args = p.get("args", [])
        if not isinstance(args, list) or not all(isinstance(x, str) for x in args):
            raise ConfigError(f"prerequisites.{p['name']}.args doit être une liste de chaînes.")
    associations = cfg.get("fileAssociations", [])
    if not isinstance(associations, list): raise ConfigError("fileAssociations doit être une liste.")
    for item in associations:
        if not isinstance(item, dict) or not EXT.fullmatch(str(item.get("extension", ""))): raise ConfigError("Association invalide : extension attendue, ex. .bkd.")
        if not item.get("description"): raise ConfigError("Chaque association doit avoir une description.")
    services = cfg.get("services", [])
    if not isinstance(services, list): raise ConfigError("services doit être une liste.")
    service_names = set()
    for svc in services:
        if not isinstance(svc, dict): raise ConfigError("Chaque service doit être un objet.")
        for key in ("name", "executable"):
            if not isinstance(svc.get(key), str) or not svc[key].strip(): raise ConfigError(f"services[].{key} est obligatoire.")
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,80}", svc["name"]): raise ConfigError("Nom de service Windows invalide.")
        if svc["name"].lower() in service_names: raise ConfigError("Nom de service dupliqué.")
        service_names.add(svc["name"].lower())
        exe = Path(svc["executable"])
        if exe.is_absolute() or ".." in exe.parts or ":" in svc["executable"]: raise ConfigError(f"Chemin du service non sécurisé : {svc['executable']}")
        if not (source / exe).is_file(): raise ConfigError(f"Exécutable du service introuvable dans application.source : {svc['executable']}")
        if svc.get("start", "auto") not in ("auto", "demand", "disabled"): raise ConfigError("services[].start doit être auto, demand ou disabled.")
        args = svc.get("arguments", [])
        if not isinstance(args, list) or not all(isinstance(x, str) for x in args): raise ConfigError("services[].arguments doit être une liste de chaînes.")
    if services and scope != "machine": raise ConfigError("Les services Windows nécessitent installer.scope=machine.")
    signing = cfg.get("signing", {})
    if signing is None: signing = {}
    if not isinstance(signing, dict): raise ConfigError("signing doit être un objet.")
    if signing.get("enabled", False):
        if not signing.get("certificateThumbprint"):
            raise ConfigError("signing.certificateThumbprint est obligatoire si la signature est activée.")
        if not isinstance(signing.get("timestampUrl", "https://timestamp.digicert.com"), str):
            raise ConfigError("signing.timestampUrl doit être une URL texte.")
    return cfg

def compile_config(path: Path, output: Path) -> dict:
    cfg = load_config(path)
    plan = {
        "format": "BERKIOS_SETUP_BUILD_PLAN", "planVersion": "1.0",
        "configFile": str(path.resolve()), "application": cfg["application"],
        "graphic": cfg.get("graphic", {"enabled": False}),
        "installer": {"scope": "user", "desktopShortcut": True, "startMenuShortcut": True,
                      "createUninstaller": True, **cfg.get("installer", {})},
        "prerequisites": cfg.get("prerequisites", []),
        "fileAssociations": cfg.get("fileAssociations", []),
        "services": cfg.get("services", []),
        "signing": cfg.get("signing", {}),
        "capabilities": {"package": "BKSP/1", "installScope": "user",
                         "signing": bool(cfg.get("signing", {}).get("enabled", False)),
                         "fileAssociations": bool(cfg.get("fileAssociations")),
                         "shortcutOptions": True, "uninstallerOption": True}
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return plan

def main():
    ap=argparse.ArgumentParser(description="Compile un projet .bksetup en plan de génération BERKIOS SETUP.")
    ap.add_argument("config", type=Path); ap.add_argument("-o", "--output", type=Path, default=Path("build/setup-plan.json"))
    ap.add_argument("--check", action="store_true", help="Valider sans écrire de plan")
    a=ap.parse_args()
    try:
        cfg=load_config(a.config)
        if a.check: print(f"OK — {cfg['application']['name']} {cfg['application']['version']} ({cfg['application']['target']})")
        else:
            plan=compile_config(a.config,a.output)
            print(f"Plan compilé : {a.output}\nApplication : {plan['application']['name']}\nPrérequis : {len(plan['prerequisites'])} | Associations : {len(plan['fileAssociations'])}")
    except ConfigError as e: print(f"ERREUR : {e}",file=sys.stderr); return 2
    return 0
if __name__ == "__main__": raise SystemExit(main())
