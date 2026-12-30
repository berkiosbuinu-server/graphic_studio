from __future__ import annotations
import argparse, json, os, urllib.error, urllib.request
from pathlib import Path

def main():
    p=argparse.ArgumentParser(description="Publier une fiche d'application sur BERKIOS Store")
    p.add_argument("metadata",help="Fichier JSON avec app_id, title, description, category")
    p.add_argument("--url",default=os.getenv("BKSP_REPOSITORY_URL","https://repo.exemple.com"))
    p.add_argument("--token",default=os.getenv("BKSP_REPOSITORY_API_KEY",""))
    a=p.parse_args()
    if not a.token: p.error("Définissez BKSP_REPOSITORY_API_KEY ou --token.")
    data=json.loads(Path(a.metadata).read_text(encoding="utf-8"))
    req=urllib.request.Request(a.url.rstrip("/")+"/v1/store/submissions",
        data=json.dumps(data,ensure_ascii=False).encode("utf-8"),
        headers={"Authorization":"Bearer "+a.token,"Content-Type":"application/json"},
        method="POST")
    try:
        with urllib.request.urlopen(req,timeout=60) as r:
            print(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code}: {e.read().decode('utf-8','replace')}")
if __name__=="__main__": main()
