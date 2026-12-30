from __future__ import annotations
"""BERKIOS SETUP update agent: check, stage, hash-verify and launch matching Setup.exe."""
import argparse, hashlib, json, os, platform, subprocess, sys, tempfile, urllib.parse, urllib.request
from pathlib import Path

def request_json(base: str, path: str) -> dict:
    req = urllib.request.Request(base.rstrip("/") + path, headers={"Accept":"application/json"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))

def sha256(path: Path) -> str:
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024), b""): h.update(block)
    return h.hexdigest()

def version_tuple(v: str):
    # Numeric dotted releases compare numerically; prerelease strings use a conservative text fallback.
    import re
    if re.fullmatch(r"\d+(?:\.\d+){0,3}", v):
        return (1, tuple(int(x) for x in v.split(".")))
    return (0, v.casefold())

def verify_authenticode(path: Path, allow_unsigned: bool):
    if platform.system() != "Windows":
        raise RuntimeError("L'agent de mise à jour et Setup.exe sont prévus pour Windows.")
    ps = ("$s=Get-AuthenticodeSignature -LiteralPath " + "'" + str(path).replace("'","''") +
          "'; if ($s.Status -eq 'Valid') { exit 0 } else { Write-Error ('Signature: ' + $s.Status); exit 2 }")
    result=subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-ExecutionPolicy","AllSigned","-Command",ps],
                          capture_output=True,text=True)
    if result.returncode != 0 and not allow_unsigned:
        raise RuntimeError("Setup.exe n'a pas une signature Authenticode valide. " +
                           (result.stderr.strip() or "Utilisez un installateur signé ou --allow-unsigned pour un test maîtrisé."))
    if result.returncode != 0:
        print("AVERTISSEMENT : installateur non signé ou signature invalide (mode développement).", file=sys.stderr)

def main():
    p=argparse.ArgumentParser(description="BERKIOS SETUP Auto Update Agent 2.4")
    p.add_argument("--url",default=os.getenv("BKSP_REPOSITORY_URL","http://127.0.0.1:8080"))
    p.add_argument("--app-id",required=True)
    p.add_argument("--installed-version",required=True)
    p.add_argument("--install-dir",required=True)
    p.add_argument("--channel",choices=("stable","beta"),default="stable")
    p.add_argument("--allow-unsigned",action="store_true",help="Autorise un Setup.exe non signé (développement uniquement)")
    p.add_argument("--check-only",action="store_true",help="Vérifie seulement si une mise à jour existe")
    p.add_argument("--state-file",help="Fichier d'état local mis à jour après une installation réussie")
    args=p.parse_args()
    if platform.system() != "Windows":
        raise RuntimeError("BERKIOS SETUP Auto Update Agent nécessite Windows.")
    install_dir=Path(args.install_dir).expanduser().resolve()
    marker=install_dir/".berkios-install.json"
    if not install_dir.is_dir() or not marker.is_file():
        raise RuntimeError("Installation BERKIOS existante introuvable : .berkios-install.json absent.")
    try:
        installed=json.loads(marker.read_text(encoding="utf-8"))
    except Exception as exc:
        raise RuntimeError(f"Manifeste d'installation illisible : {exc}") from exc
    # The BKSP runtime stores an ownership list (JSON array) in this marker.
    # It does not contain app_id/version metadata.
    if not isinstance(installed,list) or not all(isinstance(item,str) for item in installed):
        raise RuntimeError("Manifeste .berkios-install.json invalide : liste de fichiers attendue.")
    encoded=urllib.parse.quote(args.app_id,safe="")
    release=request_json(args.url,f"/v1/apps/{encoded}/latest?channel={args.channel}")
    latest=str(release["version"])
    if version_tuple(latest) <= version_tuple(args.installed_version):
        print(f"{args.app_id} est à jour ({args.installed_version}, canal {args.channel}).")
        return 0
    print(f"Mise à jour disponible : {args.installed_version} -> {latest} ({args.channel}).")
    if args.check_only:
        return 10
    setup_url=release.get("setup_download_url")
    setup_hash=release.get("setup_sha256")
    if not setup_url or not setup_hash:
        raise RuntimeError("Cette version n'a pas de Setup.exe associé. Republiez le .bksp avec --setup-exe pour activer les mises à jour.")
    if not str(setup_url).startswith("/v1/"):
        raise RuntimeError("URL d'installateur inattendue.")
    staging=Path(tempfile.mkdtemp(prefix="berkios-update-"))
    setup_path=staging/f"{args.app_id}-{latest}-Setup.exe"
    try:
        req=urllib.request.Request(args.url.rstrip("/") + setup_url)
        with urllib.request.urlopen(req,timeout=600) as response, setup_path.open("wb") as out:
            while True:
                block=response.read(1024*1024)
                if not block: break
                out.write(block)
        actual=sha256(setup_path)
        if actual.lower() != str(setup_hash).lower():
            raise RuntimeError("Échec SHA-256 : l'installateur téléchargé ne correspond pas aux métadonnées du dépôt.")
        verify_authenticode(setup_path,args.allow_unsigned)
        print(f"Installateur vérifié : {setup_path}")
        print("Lancement de l'assistant : confirmez le dossier existant pour effectuer la mise à jour.")
        process=subprocess.Popen([str(setup_path)],cwd=str(staging),close_fds=True)
        # Wait for the interactive setup to close. Only a successful exit advances
        # the scheduler's local version state; cancelling/failing keeps the old version.
        exit_code=process.wait()
        if exit_code != 0:
            raise RuntimeError(f"Setup.exe s'est terminé avec le code {exit_code}; version locale non modifiée.")
        if args.state_file:
            state_path=Path(args.state_file).expanduser().resolve()
            state=json.loads(state_path.read_text(encoding="utf-8"))
            if state.get("app_id") != args.app_id:
                raise RuntimeError("Le fichier d'état ne correspond pas à l'application.")
            state["installed_version"]=latest
            tmp=state_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding="utf-8")
            os.replace(tmp,state_path)
        return 0
    except Exception:
        # Keep staged artifacts only on success so diagnostics are not lost on failure.
        import shutil
        shutil.rmtree(staging,ignore_errors=True)
        raise

if __name__=="__main__":
    try: raise SystemExit(main())
    except Exception as exc:
        print(f"ERREUR UPDATE: {exc}",file=sys.stderr)
        raise SystemExit(1)
