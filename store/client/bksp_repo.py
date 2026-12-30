from __future__ import annotations
import argparse, hashlib, json, os, sys, urllib.error, urllib.parse, urllib.request, http.client, ssl
from pathlib import Path

def request(base, path, method="GET", data=None, headers=None, timeout=120):
    req=urllib.request.Request(base.rstrip("/") + path, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read(), response.headers
    except urllib.error.HTTPError as e:
        body=e.read().decode("utf-8","replace")
        raise RuntimeError(f"HTTP {e.code}: {body}") from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"Repository unreachable: {e}") from e

def digest(path):
    h=hashlib.sha256()
    with open(path,"rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""): h.update(chunk)
    return h.hexdigest()

def stream_upload(base, path, token, setup_path=None, channel="stable"):
    parsed=urllib.parse.urlsplit(base.rstrip("/")+"/v1/packages")
    if parsed.scheme not in ("http","https") or not parsed.netloc:
        raise RuntimeError("Repository URL must use http:// or https://.")
    conn_cls=http.client.HTTPSConnection if parsed.scheme=="https" else http.client.HTTPConnection
    conn=conn_cls(parsed.netloc, timeout=600, context=ssl.create_default_context()) if parsed.scheme=="https" else conn_cls(parsed.netloc, timeout=600)
    boundary="----BERKIOSSETUPBOUNDARY"
    parts=[(f"--{boundary}\r\nContent-Disposition: form-data; name=\"channel\"\r\n\r\n".encode(), channel.encode())]
    files=[("file",path)]
    if setup_path: files.append(("setup_file",setup_path))
    for name, fp in files:
        head=(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{fp.name}\"\r\n"
              "Content-Type: application/octet-stream\r\n\r\n").encode()
        parts.append((head, fp))
    suffix=f"\r\n--{boundary}--\r\n".encode()
    total=len(suffix)
    for head, value in parts:
        total += len(head) + (len(value) if isinstance(value,bytes) else value.stat().st_size) + 2
    conn.putrequest("POST", (parsed.path.rstrip("/") or "")+"/v1/packages")
    conn.putheader("Authorization",f"Bearer {token}")
    conn.putheader("Content-Type",f"multipart/form-data; boundary={boundary}")
    conn.putheader("Content-Length",str(total)); conn.endheaders()
    for head, value in parts:
        conn.send(head)
        if isinstance(value,bytes): conn.send(value)
        else:
            with value.open("rb") as f:
                for chunk in iter(lambda:f.read(1024*1024),b""): conn.send(chunk)
        conn.send(b"\r\n")
    conn.send(suffix)
    response=conn.getresponse(); body=response.read(); status=response.status; conn.close()
    if status < 200 or status >= 300: raise RuntimeError(f"HTTP {status}: {body.decode('utf-8','replace')}")
    return body

def publish(args):
    path=Path(args.package)
    if not path.is_file() or path.suffix.lower()!=".bksp": raise RuntimeError("Select an existing .bksp file.")
    token=os.getenv("BKSP_REPOSITORY_API_KEY","")
    if not token: raise RuntimeError("Set BKSP_REPOSITORY_API_KEY before publishing.")
    if path.stat().st_size > args.max_bytes: raise RuntimeError("Package exceeds --max-bytes.")
    setup_path = Path(args.setup_exe) if args.setup_exe else None
    if setup_path and (not setup_path.is_file() or setup_path.suffix.lower() != ".exe"):
        raise RuntimeError("--setup-exe must point to an existing Windows .exe.")
    result=stream_upload(args.url,path,token,setup_path,args.channel)
    print(json.dumps(json.loads(result),indent=2))

def list_apps(args):
    query=urllib.parse.urlencode({k:v for k,v in {"q":args.query,"target":args.target,"channel":args.channel}.items() if v})
    data,_=request(args.url,"/v1/apps"+("?"+query if query else ""))
    obj=json.loads(data)
    print(json.dumps(obj,indent=2,ensure_ascii=False))

def info(args):
    data,_=request(args.url,"/v1/apps/"+urllib.parse.quote(args.app_id,safe=""))
    print(json.dumps(json.loads(data),indent=2,ensure_ascii=False))

def download(args):
    path=Path(args.output)
    path.parent.mkdir(parents=True,exist_ok=True)
    basepath="/v1/apps/"+urllib.parse.quote(args.app_id,safe="")+"/"+urllib.parse.quote(args.version,safe="")
    metadata,_=request(args.url,basepath)
    expected=json.loads(metadata).get("sha256")
    if not expected: raise RuntimeError("Repository metadata does not include a package checksum.")
    url=basepath+"/download"
    req=urllib.request.Request(args.url.rstrip("/") + url)
    temp=path.with_suffix(path.suffix+".part")
    try:
        with urllib.request.urlopen(req,timeout=600) as response, temp.open("wb") as out:
            h=hashlib.sha256()
            for chunk in iter(lambda:response.read(1024*1024),b""):
                out.write(chunk); h.update(chunk)
        with temp.open("rb") as f:
            if temp.stat().st_size<52 or f.read(4)!=b"BKSP": raise RuntimeError("Downloaded file is not a BKSP package.")
        if h.hexdigest() != expected: raise RuntimeError("Downloaded package SHA-256 differs from repository metadata.")
        temp.replace(path)
        print(f"Downloaded {path} ({path.stat().st_size} bytes, sha256={h.hexdigest()})")
    except Exception:
        temp.unlink(missing_ok=True)
        raise

def delete(args):
    token=os.getenv("BKSP_REPOSITORY_API_KEY","")
    if not token: raise RuntimeError("Set BKSP_REPOSITORY_API_KEY before deleting.")
    url="/v1/apps/"+urllib.parse.quote(args.app_id,safe="")+"/"+urllib.parse.quote(args.version,safe="")
    data,_=request(args.url,url,"DELETE",headers={"Authorization":f"Bearer {token}"})
    print(json.dumps(json.loads(data),indent=2))

def main():
    p=argparse.ArgumentParser(description="BERKIOS SETUP — Package Repository client")
    p.add_argument("--url",default=os.getenv("BKSP_REPOSITORY_URL","http://127.0.0.1:8080"))
    sub=p.add_subparsers(dest="command",required=True)
    a=sub.add_parser("publish"); a.add_argument("package"); a.add_argument("--max-bytes",type=int,default=2*1024**3); a.add_argument("--channel",choices=("stable","beta"),default="stable"); a.add_argument("--setup-exe",help="Optional matching Setup.exe for end-user updates"); a.set_defaults(func=publish)
    a=sub.add_parser("list"); a.add_argument("--query",default=""); a.add_argument("--target",default=""); a.add_argument("--channel",choices=("stable","beta"),default="stable"); a.set_defaults(func=list_apps)
    a=sub.add_parser("info"); a.add_argument("app_id"); a.set_defaults(func=info)
    a=sub.add_parser("download"); a.add_argument("app_id"); a.add_argument("version"); a.add_argument("--output",required=True); a.set_defaults(func=download)
    a=sub.add_parser("delete"); a.add_argument("app_id"); a.add_argument("version"); a.set_defaults(func=delete)
    args=p.parse_args()
    try: args.func(args)
    except Exception as e: print(f"ERREUR: {e}",file=sys.stderr); return 1
    return 0
if __name__=="__main__": raise SystemExit(main())
