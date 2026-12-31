"""Caméra, QR, micro, PDF et vidéo côté Python. Modules optionnels, importés à l'usage."""
from __future__ import annotations

import base64
import os
import subprocess
import sys
import wave
from pathlib import Path

# type de composant -> (module à importer, paquet pip)
REQUIRES = {"camera": ("cv2", "opencv-python-headless"), "qrscanner": ("cv2", "opencv-python-headless"),
            "audiorecorder": ("sounddevice", "sounddevice"), "pdfreader": ("pypdfium2", "pypdfium2 pillow")}


def data_uri(png: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png).decode()


def capture():
    import cv2
    camera = cv2.VideoCapture(0)
    try:
        for _ in range(8):  # laisser l'exposition se régler
            ok, frame = camera.read()
        if not ok:
            raise RuntimeError("Caméra indisponible")
        return frame
    finally:
        camera.release()


def frame_uri(frame) -> str:
    import cv2
    return data_uri(cv2.imencode(".png", frame)[1].tobytes())


def read_qr(frame) -> str:
    import cv2
    return cv2.QRCodeDetector().detectAndDecode(frame)[0]


class Recorder:
    def __init__(self, path: Path):
        import sounddevice
        self.path, self.chunks = path, []
        self.stream = sounddevice.RawInputStream(samplerate=44100, channels=1, dtype="int16",
                                                 callback=lambda data, *_: self.chunks.append(bytes(data)))
        self.stream.start()

    def stop(self) -> str:
        self.stream.stop()
        self.stream.close()
        with wave.open(str(self.path), "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(44100)
            out.writeframes(b"".join(self.chunks))
        return str(self.path)


def pdf_page(path: str, page: int) -> tuple[str, int, int]:
    """Image de la page demandée, numéro retenu et nombre de pages."""
    import io
    import pypdfium2
    document = pypdfium2.PdfDocument(path)
    try:
        count = len(document)
        page = max(0, min(page, count - 1))
        buffer = io.BytesIO()
        document[page].render(scale=1.5).to_pil().save(buffer, "PNG")
        return data_uri(buffer.getvalue()), page, count
    finally:
        document.close()


def open_external(source: str, folder: Path):
    """Ouvre un fichier, une adresse https ou une vidéo intégrée avec le lecteur du système."""
    if source.startswith("data:video/"):
        header, encoded = source.split(",", 1)
        target = folder / ("video." + ("webm" if "webm" in header else "mp4"))
        target.write_bytes(base64.b64decode(encoded))
        source = str(target)
    elif not source.startswith("https://"):
        if Path(source).suffix.lower() not in {".mp4", ".webm", ".mkv", ".mov", ".avi", ".wav", ".mp3", ".ogg", ".pdf"}:
            raise ValueError("Type de fichier non autorisé")
        if not Path(source).is_file():
            raise FileNotFoundError(source)
    if sys.platform == "win32":
        os.startfile(source)
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", source])
