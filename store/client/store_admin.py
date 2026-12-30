from __future__ import annotations
"""Modération BERKIOS Store : lister, approuver ou rejeter les fiches."""
import argparse, json, os, urllib.error, urllib.parse, urllib.request

def call(base, path, token, payload=None):
    req = urllib.request.Request(base.rstrip("/") + path,
        data=None if payload is None else json.dumps(payload).encode("utf-8"),
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')}")
    except urllib.error.URLError as e:
        raise SystemExit(f"Store injoignable : {e.reason}")

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--url", default=os.getenv("BKSP_REPOSITORY_URL", "http://127.0.0.1:8080"))
    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("list")
    for name in ("approve", "reject"):
        a = sub.add_parser(name); a.add_argument("app_id"); a.add_argument("--note", default="")
    args = p.parse_args()
    token = os.getenv("BKSP_STORE_ADMIN_KEY", "")
    if not token: p.error("Définissez BKSP_STORE_ADMIN_KEY.")
    if args.command == "list":
        result = call(args.url, "/v1/store/admin/submissions", token)
    else:
        status = "approved" if args.command == "approve" else "rejected"
        result = call(args.url, f"/v1/store/admin/apps/{urllib.parse.quote(args.app_id, safe='')}/review",
                      token, {"status": status, "note": args.note})
    print(json.dumps(result, indent=2, ensure_ascii=False))

if __name__ == "__main__":
    main()
