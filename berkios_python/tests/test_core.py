import tempfile, unittest
from pathlib import Path
from berkios_python.core import inspect_project, import_project, validate_manifest

class BridgeTests(unittest.TestCase):
    def test_detect_flet(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/'main.py').write_text('import flet as ft\ndef main(page):\n page.add(ft.Text("Salut"))\n',encoding='utf8')
            r=inspect_project(root)
            self.assertIn('flet',r['frameworks']); self.assertEqual(r['entrypoint'],'main.py')
    def test_detect_pyside6_and_manifest(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/'app.py').write_text('from PySide6.QtWidgets import QApplication, QPushButton\n',encoding='utf8')
            out=import_project(root)
            m=validate_manifest(out['manifest'])
            self.assertIn('pyside6',m['frameworks'])
    def test_no_python_execution_during_import(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); marker=root/'executed'; (root/'main.py').write_text(f"open({str(marker)!r}, 'w').write('bad')\n",encoding='utf8')
            import_project(root)
            self.assertFalse(marker.exists())
if __name__=='__main__': unittest.main()
