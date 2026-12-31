import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from berkios_installer.runtime import Runtime, grid, make_server


class RuntimeTest(unittest.TestCase):
    def test_checkbox_keeps_label_and_grid_is_normalised(self):
        box = {"id": "c", "name": "case", "type": "checkbox", "text": "Accepter", "x": 0, "y": 0, "width": 9, "height": 9}
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder, "p.berkios.json")
            project.write_text(json.dumps({"interfaces": [{"id": "i", "canvas": {}, "widgets": [box]}]}))
            runtime = Runtime(project)
            runtime.event({"values": {"c": "true"}})
            seen = runtime.state()["widgets"][0]
            self.assertEqual((seen["text"], seen["value"]), ("Accepter", "true"))
        self.assertEqual(grid({"columns": "n:Nom, a:Âge", "rows": [{"n": "Ada", "a": 3}]}), (["Nom", "Âge"], [["Ada", "3"]]))

    def test_click_runs_python_over_http(self):
        base = {"x": 0, "y": 0, "width": 10, "height": 10}
        widgets = [{**base, "id": "b", "name": "bouton", "type": "button", "text": "Go"},
                   {**base, "id": "e", "name": "etat", "type": "label", "text": ""}]
        data = {"interfaces": [{"id": "i", "name": "A", "canvas": {}, "widgets": widgets}],
                "pyCode": '@app.on("click", "bouton")\ndef f(b):\n    app["etat"].text = "ok"\n'}
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder, "p.berkios.json")
            project.write_text(json.dumps(data))
            server = make_server(Runtime(project), "t")
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f"http://127.0.0.1:{server.server_port}/"
            try:
                with self.assertRaises(urllib.error.HTTPError):
                    urllib.request.urlopen(url)
                request = urllib.request.Request(url, json.dumps({"id": "b", "event": "click"}).encode(), {"X-Berkios-Token": "t"})
                state = json.load(urllib.request.urlopen(request))
                self.assertEqual(state["widgets"][1]["text"], "ok")
                self.assertEqual(state["error"], "")
            finally:
                server.shutdown()
                server.server_close()

class ChunkedRequestTest(unittest.TestCase):
    """Le client Dart envoie ses événements sans Content-Length (« chunked »)."""

    def test_chunked_click_and_bad_request_get_an_answer(self):
        import http.client
        box = {"id": "e", "name": "etat", "type": "label", "text": "", "x": 0, "y": 0, "width": 9, "height": 9}
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder, "p.berkios.json")
            project.write_text(json.dumps({"interfaces": [{"id": "i", "canvas": {}, "widgets": [box]}]}))
            server = make_server(Runtime(project), "t")
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                for body, expected in ((b'{"id": "e", "event": "click"}', 200), (b"pas du json", 500)):
                    link = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=10)
                    link.request("POST", "/", iter([body]), {"X-Berkios-Token": "t"}, encode_chunked=True)
                    answer = link.getresponse()
                    self.assertEqual(answer.status, expected)
                    json.load(answer)
                    link.close()
            finally:
                server.shutdown()
                server.server_close()
