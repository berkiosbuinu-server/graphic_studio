from __future__ import annotations
"""BERKIOS SETUP 2.5 scheduled update checker for Windows."""
import argparse, ctypes, json, os, platform, re, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path

def safe_id(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9._-]{1,100}", value):
        raise ValueError("app-id invalide : utilisez lettres, chiffres, point, tiret ou underscore.")
    return value

def state_dir() -> Path:
    base=Path(os.getenv("LOCALAPPDATA") or (Path.home()/ "AppData/Local"))
    path=base/"BERKIOS"/"Updates"
    path.mkdir(parents=True,exist_ok=True)
    return path

def state_path(app_id: str) -> Path:
    return state_dir()/(safe_id(app_id)+".json")

def read_state(app_id: str) -> dict:
    path=state_path(app_id)
    if not path.is_file(): raise RuntimeError(f"Configuration absente : {path}. Réinstallez la tâche avec --install.")
    return json.loads(path.read_text(encoding="utf-8"))

def write_state(app_id: str, state: dict):
    path=state_path(app_id)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding="utf-8")
    os.replace(tmp,path)

def check_release(state: dict) -> dict | None:
    app_id=urllib.parse.quote(state["app_id"],safe="")
    url=state["url"].rstrip("/")+f"/v1/apps/{app_id}/latest?channel={state['channel']}"
    req=urllib.request.Request(url,headers={"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=45) as response: release=json.loads(response.read().decode("utf-8"))
    from updater import version_tuple
    if version_tuple(str(release["version"])) <= version_tuple(str(state["installed_version"])):
        return None
    return release

def notify_user(title: str, message: str) -> bool:
    if platform.system() != "Windows":
        raise RuntimeError("Le planificateur BERKIOS nécessite Windows.")
    MB_YESNO=0x04; MB_ICONINFORMATION=0x40; MB_SETFOREGROUND=0x10000
    result=ctypes.windll.user32.MessageBoxW(None,message,title,MB_YESNO|MB_ICONINFORMATION|MB_SETFOREGROUND)
    return result == 6  # IDYES

def run_check(app_id: str) -> int:
    state=read_state(app_id)
    release=check_release(state)
    if not release:
        return 0
    version=str(release["version"])
    message=(f"Une mise à jour de {state.get('name',app_id)} est disponible.\\n\\n"
             f"Version installée : {state['installed_version']}\\nNouvelle version : {version}\\n"
             f"Canal : {state['channel']}\\n\\nVoulez-vous lancer l'assistant de mise à jour maintenant ?")
    if not notify_user("BERKIOS — Mise à jour disponible",message):
        return 0
    updater=Path(__file__).with_name("updater.py")
    cmd=[sys.executable,str(updater),"--url",state["url"],"--app-id",app_id,
         "--installed-version",str(state["installed_version"]),"--install-dir",state["install_dir"],
         "--channel",state["channel"],"--state-file",str(state_path(app_id))]
    if state.get("allow_unsigned"): cmd.append("--allow-unsigned")
    subprocess.Popen(cmd,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    return 0

def install_task(app_id: str, every_hours: int):
    if platform.system() != "Windows": raise RuntimeError("L'installation de tâche exige Windows.")
    if not 1 <= every_hours <= 24: raise ValueError("every-hours doit être compris entre 1 et 24.")
    script=Path(__file__).resolve()
    python=Path(sys.executable)
    if python.name.lower()=="python.exe": python=python.with_name("pythonw.exe")
    command=[str(python),str(script),"--run","--app-id",app_id]
    task_action=subprocess.list2cmdline(command)
    task_name=f"BERKIOS-Update-{app_id}"
    result=subprocess.run(["schtasks.exe","/Create","/F","/SC","HOURLY","/MO",str(every_hours),
                           "/TN",task_name,"/TR",task_action,"/IT"],
                          capture_output=True,text=True)
    if result.returncode: raise RuntimeError(result.stderr.strip() or result.stdout.strip() or "Échec schtasks /Create.")
    return task_name

def remove_task(app_id: str):
    task_name=f"BERKIOS-Update-{safe_id(app_id)}"
    result=subprocess.run(["schtasks.exe","/Delete","/F","/TN",task_name],capture_output=True,text=True)
    if result.returncode and "cannot find" not in (result.stderr+result.stdout).lower():
        raise RuntimeError(result.stderr.strip() or result.stdout.strip())
    return task_name

def main():
    p=argparse.ArgumentParser(description="BERKIOS SETUP 2.5 — Planificateur de mises à jour")
    p.add_argument("--url",default=os.getenv("BKSP_REPOSITORY_URL","https://repo.exemple.com"))
    p.add_argument("--app-id",required=True)
    p.add_argument("--name",default="")
    p.add_argument("--installed-version",default="")
    p.add_argument("--install-dir",default="")
    p.add_argument("--channel",choices=("stable","beta"),default="stable")
    p.add_argument("--every-hours",type=int,default=6)
    p.add_argument("--allow-unsigned",action="store_true",help="Développement uniquement.")
    mode=p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--install",action="store_true",help="Enregistre la configuration et la tâche planifiée.")
    mode.add_argument("--remove",action="store_true",help="Supprime la tâche planifiée.")
    mode.add_argument("--run",action="store_true",help="Exécute un contrôle maintenant.")
    mode.add_argument("--status",action="store_true",help="Affiche la configuration enregistrée.")
    args=p.parse_args()
    app_id=safe_id(args.app_id)
    if args.install:
        if not args.installed_version or not args.install_dir:
            p.error("--install nécessite --installed-version et --install-dir.")
        install_dir=str(Path(args.install_dir).expanduser().resolve())
        marker=Path(install_dir)/".berkios-install.json"
        if not Path(install_dir).is_dir() or not marker.is_file():
            raise RuntimeError("Dossier d'installation BERKIOS invalide : manifeste .berkios-install.json absent.")
        # In the current installer, the marker is an ownership list (JSON array), not an app metadata object.
        marker_data=json.loads(marker.read_text(encoding="utf-8"))
        if not isinstance(marker_data,list): raise RuntimeError("Le manifeste de fichiers installés est invalide.")
        state={"app_id":app_id,"name":args.name or app_id,"url":args.url.rstrip("/"),
               "installed_version":args.installed_version,"install_dir":install_dir,
               "channel":args.channel,"allow_unsigned":bool(args.allow_unsigned),
               "every_hours":args.every_hours}
        write_state(app_id,state)
        task=install_task(app_id,args.every_hours)
        print(f"Tâche {task} créée. Contrôle toutes les {args.every_hours} heure(s), pour l'utilisateur connecté.")
    elif args.remove:
        task=remove_task(app_id)
        print(f"Tâche {task} supprimée. La configuration locale est conservée.")
    elif args.status:
        print(json.dumps(read_state(app_id),ensure_ascii=False,indent=2))
    else:
        raise SystemExit(run_check(app_id))

if __name__=="__main__":
    try: raise SystemExit(main())
    except Exception as exc:
        print(f"ERREUR SCHEDULER: {exc}",file=sys.stderr)
        raise SystemExit(1)
