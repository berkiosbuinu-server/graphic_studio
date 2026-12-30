from __future__ import annotations
import hashlib, json, os, re, sqlite3, tempfile, tarfile, posixpath, secrets
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile, Query
from fastapi.responses import FileResponse
import zstandard
from fastapi.responses import HTMLResponse, RedirectResponse

APP_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$")
VERSION_RE = re.compile(r"^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$")
MAGIC = b"BKSP"
HEADER_LEN = 52
MAX_PACKAGE_BYTES = int(os.getenv("BKSP_MAX_UPLOAD_BYTES", str(2 * 1024**3)))
ROOT = Path(os.getenv("BKSP_REPOSITORY_ROOT", "./repository-data")).resolve()
DB = ROOT / "repository.sqlite3"
API_KEY = os.getenv("BKSP_REPOSITORY_API_KEY", "")
STORE_ADMIN_KEY = os.getenv("BKSP_STORE_ADMIN_KEY", "")
STORE_UI = Path(__file__).parent / "web" / "index.html"
STORE_CATEGORIES = ["Business", "Education", "Finance", "Health", "Productivity", "Utilities", "Development", "Graphics", "Communication", "Games", "Other"]
app = FastAPI(title="BERKIOS Package Repository", version="3.0.0",
              description="Private/public registry for verified BERKIOS .bksp packages")

def db():
    ROOT.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS packages (
        app_id TEXT NOT NULL, version TEXT NOT NULL, name TEXT NOT NULL,
        publisher TEXT NOT NULL, target TEXT NOT NULL, filename TEXT NOT NULL,
        size INTEGER NOT NULL, sha256 TEXT NOT NULL, uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(app_id, version))""")
    # Backward-compatible migration for repositories created with v2.3.
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(packages)").fetchall()}
    if "channel" not in cols:
        conn.execute("ALTER TABLE packages ADD COLUMN channel TEXT NOT NULL DEFAULT 'stable'")
    if "setup_filename" not in cols:
        conn.execute("ALTER TABLE packages ADD COLUMN setup_filename TEXT")
    if "setup_sha256" not in cols:
        conn.execute("ALTER TABLE packages ADD COLUMN setup_sha256 TEXT")
    conn.execute("""CREATE TABLE IF NOT EXISTS store_listings (
        app_id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
        category TEXT NOT NULL, website TEXT NOT NULL DEFAULT '', support_url TEXT NOT NULL DEFAULT '',
        privacy_url TEXT NOT NULL DEFAULT '', icon_url TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending',
        submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT, review_note TEXT NOT NULL DEFAULT '')""")
    conn.commit()
    return conn

def check_auth(authorization: Optional[str]):
    if not API_KEY:
        raise HTTPException(503, "Repository write API is disabled: configure BKSP_REPOSITORY_API_KEY.")
    expected = f"Bearer {API_KEY}"
    if not authorization or not secrets.compare_digest(authorization, expected):
        raise HTTPException(401, "Invalid repository API token.")

def check_store_admin(authorization: Optional[str]):
    if not STORE_ADMIN_KEY:
        raise HTTPException(503, "Store moderation is disabled: configure BKSP_STORE_ADMIN_KEY.")
    expected = f"Bearer {STORE_ADMIN_KEY}"
    if not authorization or not secrets.compare_digest(authorization, expected):
        raise HTTPException(401, "Invalid store administrator token.")

def is_staff(authorization: Optional[str]) -> bool:
    """Éditeur ou modérateur authentifié : voit aussi les applications non approuvées."""
    if not authorization: return False
    return any(key and secrets.compare_digest(authorization.encode(), f"Bearer {key}".encode())
               for key in (API_KEY, STORE_ADMIN_KEY))

def require_public(app_id: str, authorization: Optional[str]):
    """Sans clé, seule une application approuvée par la modération est lisible ou téléchargeable."""
    if is_staff(authorization): return
    conn = db()
    approved = conn.execute("SELECT 1 FROM store_listings WHERE app_id=? AND status='approved'", (app_id,)).fetchone()
    conn.close()
    if not approved: raise HTTPException(404, "Application not found.")

def valid_public_url(value: str, field: str):
    if not value:
        return ""
    from urllib.parse import urlsplit
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise HTTPException(400, f"{field} must be an HTTPS URL.")
    return value

def parse_bksp(path: Path):
    size = path.stat().st_size
    if size < HEADER_LEN or size > MAX_PACKAGE_BYTES:
        raise HTTPException(413, "Package size outside configured limits.")
    with path.open("rb") as f:
        header = f.read(HEADER_LEN)
        if header[:4] != MAGIC:
            raise HTTPException(400, "Not a BERKIOS BKSP package.")
        fmt = int.from_bytes(header[4:6], "little")
        manifest_len = int.from_bytes(header[8:12], "little")
        payload_len = int.from_bytes(header[12:20], "little")
        if fmt != 1 or manifest_len < 2 or manifest_len > 16*1024*1024:
            raise HTTPException(400, "Unsupported BKSP header.")
        if payload_len <= 0 or HEADER_LEN + manifest_len + payload_len != size:
            raise HTTPException(400, "BKSP length fields do not match file size.")
        manifest_bytes = f.read(manifest_len)
        payload_offset = HEADER_LEN + manifest_len
        outer_hash = hashlib.sha256(manifest_bytes)
        remaining = payload_len
        while remaining:
            chunk = f.read(min(1024*1024, remaining))
            if not chunk: raise HTTPException(400, "Truncated BKSP payload.")
            outer_hash.update(chunk); remaining -= len(chunk)
        if outer_hash.digest() != header[20:52]:
            raise HTTPException(400, "BKSP SHA-256 integrity check failed.")
        try:
            m = json.loads(manifest_bytes)
        except Exception:
            raise HTTPException(400, "Invalid BKSP JSON manifest.")
        if m.get("format") != "BKSP/1":
            raise HTTPException(400, "Unsupported BKSP manifest format.")
        for field in ("app_id", "name", "version", "target", "files"):
            if field not in m: raise HTTPException(400, f"Missing manifest field: {field}")
        if not APP_ID_RE.fullmatch(str(m["app_id"])) or not VERSION_RE.fullmatch(str(m["version"])):
            raise HTTPException(400, "Invalid app_id or version in manifest.")
        if not isinstance(m["files"], list) or len(m["files"]) > 100000:
            raise HTTPException(400, "Invalid files manifest.")
        expected = {}
        for record in m["files"]:
            rel = record.get("path")
            if not isinstance(rel, str) or not rel or rel.startswith(("/", "\\")) or "\\" in rel:
                raise HTTPException(400, "Unsafe path in BKSP file manifest.")
            parts = rel.split("/")
            if any(part in ("", ".", "..") for part in parts) or ":" in parts[0]:
                raise HTTPException(400, "Unsafe path in BKSP file manifest.")
            if rel in expected: raise HTTPException(400, "Duplicate path in BKSP file manifest.")
            if not isinstance(record.get("size"), int) or record["size"] < 0:
                raise HTTPException(400, "Invalid file size in BKSP manifest.")
            if not re.fullmatch(r"[0-9a-f]{64}", str(record.get("sha256", ""))):
                raise HTTPException(400, "Invalid file SHA-256 in BKSP manifest.")
            expected[rel] = record
        # Re-open at the payload offset and validate the compressed tar against every manifest record.
        f.seek(payload_offset)
        seen = set()
        total_uncompressed = 0
        try:
            reader = zstandard.ZstdDecompressor().stream_reader(f)
            with tarfile.open(fileobj=reader, mode="r|") as archive:
                for member in archive:
                    if not member.isfile():
                        raise HTTPException(400, "BKSP payload contains a non-regular file.")
                    rel = member.name.replace("\\", "/")
                    parts = rel.split("/")
                    if rel.startswith("/") or any(part in ("", ".", "..") for part in parts) or ":" in parts[0]:
                        raise HTTPException(400, "Unsafe path in BKSP payload.")
                    if rel in seen or rel not in expected:
                        raise HTTPException(400, "Duplicate or undeclared file in BKSP payload.")
                    seen.add(rel)
                    if member.size != expected[rel]["size"]:
                        raise HTTPException(400, f"File size mismatch: {rel}")
                    source = archive.extractfile(member)
                    if source is None: raise HTTPException(400, f"Cannot read package file: {rel}")
                    h = hashlib.sha256()
                    remaining_file = member.size
                    while remaining_file:
                        chunk = source.read(min(1024*1024, remaining_file))
                        if not chunk: raise HTTPException(400, f"Truncated package file: {rel}")
                        h.update(chunk); remaining_file -= len(chunk)
                    total_uncompressed += member.size
                    if total_uncompressed > int(os.getenv("BKSP_MAX_UNCOMPRESSED_BYTES", str(8*1024**3))):
                        raise HTTPException(413, "Uncompressed package exceeds repository safety limit.")
                    if h.hexdigest() != expected[rel]["sha256"]:
                        raise HTTPException(400, f"File SHA-256 mismatch: {rel}")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(400, f"Invalid Zstandard/TAR payload: {exc}") from exc
        if seen != set(expected):
            raise HTTPException(400, "BKSP manifest and payload file lists differ.")
    return m

def version_key(v: str):
    # Numeric dotted versions sort numerically; other version strings fall back to casefolded text.
    nums = re.fullmatch(r"\d+(?:\.\d+){0,3}", v)
    if nums:
        return (1, tuple(int(x) for x in v.split(".")))
    return (0, v.casefold())

@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/store")

@app.get("/store", response_class=HTMLResponse)
def store_home():
    if not STORE_UI.is_file():
        raise HTTPException(404, "BERKIOS Store web interface is not installed.")
    return HTMLResponse(STORE_UI.read_text(encoding="utf-8"))

@app.get("/v1/store/categories")
def store_categories():
    return {"categories": STORE_CATEGORIES}

@app.get("/v1/store/apps")
def store_catalog(q: str = Query(default="", max_length=120),
                  category: str = Query(default="", max_length=60),
                  target: str = Query(default="", max_length=60),
                  limit: int = Query(default=60, ge=1, le=100)):
    conn = db()
    rows = conn.execute("""SELECT s.*, p.version AS latest_version, p.target AS latest_target, p.publisher AS publisher,
        p.filename, p.setup_filename, p.size, p.sha256
        FROM store_listings s JOIN packages p ON p.app_id=s.app_id AND p.channel='stable'
        WHERE s.status='approved' ORDER BY s.reviewed_at DESC, p.uploaded_at DESC""").fetchall()
    conn.close()
    newest = {}
    for row in rows:
        current = newest.get(row["app_id"])
        if current is None or version_key(row["latest_version"]) > version_key(current["latest_version"]):
            newest[row["app_id"]] = row
    items = []
    for row in newest.values():
        if q and q.casefold() not in (row["title"]+" "+row["description"]+" "+row["app_id"]+" "+row["tags_json"]).casefold(): continue
        if category and row["category"].casefold() != category.casefold(): continue
        if target and row["latest_target"] != target: continue
        items.append({
            "app_id":row["app_id"],"title":row["title"],"description":row["description"],
            "category":row["category"],"publisher":row["publisher"],"website":row["website"],"support_url":row["support_url"],
            "privacy_url":row["privacy_url"],"icon_url":row["icon_url"],
            "tags":json.loads(row["tags_json"]),"latest_version":row["latest_version"],
            "target":row["latest_target"],"size":row["size"],"sha256":row["sha256"],
            "download_url":f"/v1/apps/{row['app_id']}/{row['latest_version']}/download",
            "setup_download_url":(f"/v1/apps/{row['app_id']}/{row['latest_version']}/setup" if row["setup_filename"] else None)
        })
        if len(items) >= limit: break
    return {"count":len(items),"apps":items}

@app.get("/v1/store/apps/{app_id}")
def store_app_details(app_id: str):
    conn=db()
    listing=conn.execute("SELECT * FROM store_listings WHERE app_id=? AND status='approved'",(app_id,)).fetchone()
    releases=conn.execute("SELECT version,target,size,sha256,setup_filename,uploaded_at FROM packages WHERE app_id=? AND channel='stable' ORDER BY uploaded_at DESC",(app_id,)).fetchall()
    conn.close()
    if not listing or not releases: raise HTTPException(404,"Application not found in BERKIOS Store.")
    public_listing={k:listing[k] for k in ("app_id","title","description","category","website","support_url","privacy_url","icon_url","tags_json","submitted_at")}
    return {"app_id":app_id,"listing":public_listing,"releases":[dict(r) for r in releases]}

@app.post("/v1/store/submissions",status_code=201)
def submit_store_listing(payload: dict, authorization: Optional[str]=Header(default=None)):
    check_auth(authorization)
    required=("app_id","title","description","category")
    if any(not isinstance(payload.get(k),str) or not payload[k].strip() for k in required):
        raise HTTPException(400,"app_id, title, description and category are required.")
    app_id=payload["app_id"].strip()
    if not APP_ID_RE.fullmatch(app_id): raise HTTPException(400,"Invalid app_id.")
    if payload["category"] not in STORE_CATEGORIES: raise HTTPException(400,"Unknown store category.")
    if len(payload["title"])>100 or len(payload["description"])>4000: raise HTTPException(400,"Title or description too long.")
    tags=payload.get("tags",[])
    if not isinstance(tags,list) or len(tags)>12 or any(not isinstance(t,str) or len(t)>30 for t in tags):
        raise HTTPException(400,"tags must be a list of up to 12 short strings.")
    conn=db()
    exists=conn.execute("SELECT 1 FROM packages WHERE app_id=? AND channel='stable'",(app_id,)).fetchone()
    if not exists:
        conn.close(); raise HTTPException(409,"Publish a stable BKSP release before submitting the Store listing.")
    values=(payload["title"].strip(),payload["description"].strip(),payload["category"],
            valid_public_url(payload.get("website",""),"website"),
            valid_public_url(payload.get("support_url",""),"support_url"),
            valid_public_url(payload.get("privacy_url",""),"privacy_url"),
            valid_public_url(payload.get("icon_url",""),"icon_url"),
            json.dumps(tags,ensure_ascii=False))
    # Une fiche approuvée renvoyée à l'identique reste en ligne (publication d'une nouvelle version).
    current=conn.execute("SELECT title,description,category,website,support_url,privacy_url,icon_url,tags_json FROM store_listings WHERE app_id=? AND status='approved'",(app_id,)).fetchone()
    if current and tuple(current)==values:
        conn.close()
        return {"submitted":True,"app_id":app_id,"status":"approved"}
    conn.execute("""INSERT INTO store_listings(app_id,title,description,category,website,support_url,privacy_url,icon_url,tags_json,status,reviewed_at,review_note)
        VALUES(?,?,?,?,?,?,?,?,?,'pending',NULL,'')
        ON CONFLICT(app_id) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,
        website=excluded.website,support_url=excluded.support_url,privacy_url=excluded.privacy_url,
        icon_url=excluded.icon_url,tags_json=excluded.tags_json,status='pending',submitted_at=CURRENT_TIMESTAMP,reviewed_at=NULL,review_note=''""",
        (app_id,*values))
    conn.commit(); conn.close()
    return {"submitted":True,"app_id":app_id,"status":"pending_review"}

@app.get("/v1/store/admin/submissions")
def admin_submissions(authorization: Optional[str]=Header(default=None)):
    check_store_admin(authorization)
    conn=db()
    rows=conn.execute("SELECT * FROM store_listings WHERE status='pending' ORDER BY submitted_at").fetchall()
    conn.close()
    return {"count":len(rows),"submissions":[dict(r) for r in rows]}

@app.post("/v1/store/admin/apps/{app_id}/review")
def review_store_listing(app_id: str, payload: dict, authorization: Optional[str]=Header(default=None)):
    check_store_admin(authorization)
    status=payload.get("status")
    if status not in ("approved","rejected"): raise HTTPException(400,"status must be approved or rejected.")
    note=str(payload.get("note",""))[:1000]
    conn=db()
    cur=conn.execute("UPDATE store_listings SET status=?,reviewed_at=CURRENT_TIMESTAMP,review_note=? WHERE app_id=?",
                     (status,note,app_id))
    conn.commit(); conn.close()
    if not cur.rowcount: raise HTTPException(404,"Store submission not found.")
    return {"app_id":app_id,"status":status,"note":note}

@app.get("/health")
def health():
    return {"status": "ok", "service": "BERKIOS Store & Package Repository", "version": "3.0.0"}

@app.get("/v1/apps")
def list_apps(q: str = Query(default="", max_length=120), target: str = "", channel: str = Query(default="stable", pattern="^(stable|beta)$"),
              authorization: Optional[str] = Header(default=None)):
    conn = db()
    visible = "" if is_staff(authorization) else " AND app_id IN (SELECT app_id FROM store_listings WHERE status='approved')"
    rows = conn.execute("SELECT * FROM packages WHERE channel=?" + visible + " ORDER BY app_id, uploaded_at DESC", (channel,)).fetchall()
    conn.close()
    grouped = {}
    for row in rows:
        if q and q.casefold() not in (row["name"] + " " + row["app_id"]).casefold(): continue
        if target and row["target"] != target: continue
        item = dict(row)
        current = grouped.get(row["app_id"])
        if current is None or version_key(row["version"]) > version_key(current["latest_version"]):
            grouped[row["app_id"]] = {"app_id": row["app_id"], "name": row["name"],
                "publisher": row["publisher"], "target": row["target"], "latest_version": row["version"],
                "versions": [row["version"]]}
        elif row["version"] not in grouped[row["app_id"]]["versions"]:
            grouped[row["app_id"]]["versions"].append(row["version"])
    return {"count": len(grouped), "apps": list(grouped.values())}

@app.get("/v1/apps/{app_id}/latest")
def latest_release(app_id: str, channel: str = Query(default="stable", pattern="^(stable|beta)$"),
                   authorization: Optional[str] = Header(default=None)):
    require_public(app_id, authorization)
    conn = db()
    rows = conn.execute("SELECT * FROM packages WHERE app_id=? AND channel=?", (app_id, channel)).fetchall()
    conn.close()
    if not rows:
        raise HTTPException(404, "No release found for this channel.")
    row = max(rows, key=lambda r: version_key(r["version"]))
    return {**dict(row), "download_url": f"/v1/apps/{app_id}/{row['version']}/download",
            "setup_download_url": (f"/v1/apps/{app_id}/{row['version']}/setup" if row["setup_filename"] else None)}

@app.get("/v1/apps/{app_id}")
def app_details(app_id: str, authorization: Optional[str] = Header(default=None)):
    require_public(app_id, authorization)
    conn = db()
    rows = conn.execute("SELECT * FROM packages WHERE app_id=? ORDER BY uploaded_at DESC", (app_id,)).fetchall()
    conn.close()
    if not rows: raise HTTPException(404, "Application not found.")
    return {"app_id": app_id, "name": rows[0]["name"], "versions": [dict(r) for r in rows]}

@app.get("/v1/apps/{app_id}/{version}")
def version_details(app_id: str, version: str, authorization: Optional[str] = Header(default=None)):
    require_public(app_id, authorization)
    conn = db()
    row = conn.execute("SELECT * FROM packages WHERE app_id=? AND version=?", (app_id, version)).fetchone()
    conn.close()
    if not row: raise HTTPException(404, "Package version not found.")
    return dict(row)

@app.get("/v1/apps/{app_id}/{version}/download")
def download(app_id: str, version: str, authorization: Optional[str] = Header(default=None)):
    require_public(app_id, authorization)
    conn = db()
    row = conn.execute("SELECT filename,setup_filename FROM packages WHERE app_id=? AND version=?", (app_id, version)).fetchone()
    conn.close()
    if not row: raise HTTPException(404, "Package version not found.")
    path = ROOT / row["filename"]
    if not path.is_file(): raise HTTPException(410, "Package file is missing from repository storage.")
    return FileResponse(path, media_type="application/octet-stream", filename=f"{app_id}-{version}.bksp")

@app.get("/v1/apps/{app_id}/{version}/setup")
def download_setup(app_id: str, version: str, authorization: Optional[str] = Header(default=None)):
    require_public(app_id, authorization)
    conn = db()
    row = conn.execute("SELECT setup_filename FROM packages WHERE app_id=? AND version=?", (app_id, version)).fetchone()
    conn.close()
    if not row: raise HTTPException(404, "Package version not found.")
    if not row["setup_filename"]: raise HTTPException(404, "No Setup.exe asset was published for this release.")
    path = ROOT / row["setup_filename"]
    if not path.is_file(): raise HTTPException(410, "Setup.exe asset is missing.")
    return FileResponse(path, media_type="application/vnd.microsoft.portable-executable", filename=f"{app_id}-{version}-Setup.exe")

@app.post("/v1/packages", status_code=201)
async def publish_package(file: UploadFile = File(...), setup_file: Optional[UploadFile] = File(default=None),
                          channel: str = Form(default="stable"),
                          authorization: Optional[str] = Header(default=None)):
    check_auth(authorization)
    if channel not in ("stable", "beta"):
        raise HTTPException(400, "channel must be stable or beta.")
    if setup_file and (not setup_file.filename or not setup_file.filename.lower().endswith(".exe")):
        raise HTTPException(400, "setup_file must be a Windows .exe installer.")
    if not file.filename or not file.filename.lower().endswith(".bksp"):
        raise HTTPException(400, "Upload must be a .bksp file.")
    ROOT.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix="upload-", suffix=".bksp", dir=ROOT)
    tmp = Path(tmp_name)
    total = 0
    try:
        with os.fdopen(fd, "wb") as out:
            while True:
                chunk = await file.read(1024*1024)
                if not chunk: break
                total += len(chunk)
                if total > MAX_PACKAGE_BYTES: raise HTTPException(413, "Package exceeds upload limit.")
                out.write(chunk)
        meta = parse_bksp(tmp)
        app_id, version = meta["app_id"], meta["version"]
        filename = f"{app_id}/{version}.bksp"
        destination = ROOT / filename
        destination.parent.mkdir(parents=True, exist_ok=True)
        digest_hash = hashlib.sha256()
        with tmp.open("rb") as uploaded:
            for chunk in iter(lambda: uploaded.read(1024*1024), b""): digest_hash.update(chunk)
        digest = digest_hash.hexdigest()
        setup_filename = None
        setup_digest = None
        if setup_file:
            setup_filename = f"{app_id}/{version}-Setup.exe"
            setup_dest = ROOT / setup_filename
            setup_dest.parent.mkdir(parents=True, exist_ok=True)
            setup_hash = hashlib.sha256()
            setup_tmp = setup_dest.with_suffix(".exe.upload")
            setup_size = 0
            with setup_tmp.open("wb") as out:
                while True:
                    chunk = await setup_file.read(1024*1024)
                    if not chunk: break
                    setup_size += len(chunk)
                    if setup_size > MAX_PACKAGE_BYTES:
                        raise HTTPException(413, "Setup.exe exceeds upload limit.")
                    setup_hash.update(chunk); out.write(chunk)
            setup_digest = setup_hash.hexdigest()
        conn = db()
        exists = conn.execute("SELECT 1 FROM packages WHERE app_id=? AND version=?", (app_id, version)).fetchone()
        if exists:
            conn.close()
            raise HTTPException(409, "This app version already exists. Versions are immutable.")
        os.replace(tmp, destination)
        if setup_filename:
            os.replace(setup_dest.with_suffix(".exe.upload"), ROOT / setup_filename)
        conn.execute("""INSERT INTO packages(app_id,version,name,publisher,target,filename,size,sha256,channel,setup_filename,setup_sha256)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (app_id, version, meta["name"], meta.get("publisher",""), meta["target"], filename, total, digest,
             channel, setup_filename, setup_digest))
        conn.commit(); conn.close()
        return {"published": True, "app_id": app_id, "version": version, "size": total, "sha256": digest, "channel": channel, "setup_sha256": setup_digest}
    finally:
        if tmp.exists(): tmp.unlink()
        if "setup_tmp" in locals() and setup_tmp.exists(): setup_tmp.unlink()
        await file.close()
        if setup_file:
            await setup_file.close()

@app.delete("/v1/apps/{app_id}/{version}", status_code=200)
def delete_version(app_id: str, version: str, authorization: Optional[str] = Header(default=None)):
    check_auth(authorization)
    conn = db()
    row = conn.execute("SELECT filename,setup_filename FROM packages WHERE app_id=? AND version=?", (app_id, version)).fetchone()
    if not row:
        conn.close(); raise HTTPException(404, "Package version not found.")
    path = ROOT / row["filename"]
    conn.execute("DELETE FROM packages WHERE app_id=? AND version=?", (app_id, version))
    conn.commit(); conn.close()
    if path.exists(): path.unlink()
    if row["setup_filename"]:
        setup_path = ROOT / row["setup_filename"]
        if setup_path.exists(): setup_path.unlink()
    return {"deleted": True, "app_id": app_id, "version": version}
