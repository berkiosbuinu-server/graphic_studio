"""pip install -r requirements.txt httpx pytest, puis : python -m pytest tests"""
import hashlib, importlib, io, json, sys, tarfile
from pathlib import Path

import zstandard
from fastapi.testclient import TestClient

PUB = {"Authorization": "Bearer pub"}
ADMIN = {"Authorization": "Bearer admin"}

def bksp(version):
    data = b"MZ demo"
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w") as tar:
        info = tarfile.TarInfo("app.exe"); info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    payload = zstandard.ZstdCompressor().compress(raw.getvalue())
    manifest = json.dumps({"format": "BKSP/1", "app_id": "com.berkios.demo", "name": "Demo", "version": version,
        "target": "windows-x64", "files": [{"path": "app.exe", "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}]}).encode()
    head = b"BKSP" + (1).to_bytes(2, "little") + bytes(2) + len(manifest).to_bytes(4, "little") + len(payload).to_bytes(8, "little")
    return head + hashlib.sha256(manifest + payload).digest() + manifest + payload

def test_publication_moderation_telechargement(tmp_path, monkeypatch):
    monkeypatch.setenv("BKSP_REPOSITORY_ROOT", str(tmp_path))
    monkeypatch.setenv("BKSP_REPOSITORY_API_KEY", "pub")
    monkeypatch.setenv("BKSP_STORE_ADMIN_KEY", "admin")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import app as module
    client = TestClient(importlib.reload(module).app)

    for version in ("1.10.0", "1.2.0"):  # la plus haute est envoyée en premier
        sent = client.post("/v1/packages", headers=PUB, files={"file": ("demo.bksp", bksp(version))})
        assert sent.status_code == 201, sent.text
    listing = {"app_id": "com.berkios.demo", "title": "Demo", "description": "Essai", "category": "Other"}
    assert client.post("/v1/store/submissions", headers=PUB, json=listing).status_code == 201

    # Avant approbation : rien n'est public, l'éditeur voit toujours.
    url = "/v1/apps/com.berkios.demo/1.10.0/download"
    assert client.get(url).status_code == 404
    assert client.get("/v1/apps").json()["count"] == 0
    assert client.get(url, headers=PUB).status_code == 200

    review = client.post("/v1/store/admin/apps/com.berkios.demo/review", headers=ADMIN, json={"status": "approved"})
    assert review.status_code == 200
    assert client.get(url).status_code == 200
    assert client.get("/v1/store/apps").json()["apps"][0]["latest_version"] == "1.10.0"
    assert client.get("/store").status_code == 200
    # Même fiche renvoyée : reste approuvée. Fiche modifiée : retour en attente.
    assert client.post("/v1/store/submissions", headers=PUB, json=listing).json()["status"] == "approved"
    assert client.post("/v1/store/submissions", headers=PUB, json={**listing, "title": "Autre"}).json()["status"] == "pending_review"
