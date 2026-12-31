import tempfile
import unittest
from pathlib import Path

from berkios_installer import media
from berkios_installer.runtime import Data, aggregate, series


class MediaAndDataTest(unittest.TestCase):
    def test_bound_values(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Data({"dataModels": [{"id": "v", "name": "Ventes", "seed": [{"m": "Jan", "t": "2,5"}, {"m": "Jan", "t": 1}, {"m": "Fév", "t": 4}]}]}, Path(folder))
            rows = data("Ventes")
            self.assertEqual(aggregate(rows, "t", "sum"), 7.5)
            self.assertEqual(series(rows, "m", "t"), (["Jan", "Fév"], [3.5, 4.0]))

    def test_qr_and_pdf(self):
        import cv2
        from PIL import Image
        code = cv2.QRCodeEncoder.create().encode("BERKIOS")
        code = cv2.copyMakeBorder(cv2.resize(code, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST), 30, 30, 30, 30, cv2.BORDER_CONSTANT, value=255)
        self.assertEqual(media.read_qr(code), "BERKIOS")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "a.pdf")
            Image.new("RGB", (80, 80), "white").save(path)
            image, page, count = media.pdf_page(str(path), 5)
            self.assertEqual((page, count, image[:15]), (0, 1, "data:image/png;"))
