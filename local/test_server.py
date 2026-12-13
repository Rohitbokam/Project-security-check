import json
import unittest

from fastapi.testclient import TestClient

from local.server import app, MAX_BYTES


class SourceScanTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app, base_url="http://localhost:8765")
        self.headers = {"origin": "http://localhost:8765", "content-type": "text/plain"}

    def scan(self, source):
        response = self.client.post("/api/scan", content=source, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/event-stream", response.headers["content-type"])
        return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]

    def test_bandit_finding_and_redaction(self):
        items = self.scan("assert len('do-not-return-this-value') > 0")
        findings = [event["finding"] for event in items if event["type"] == "finding"]
        self.assertEqual([(f["rule"], f["line"]) for f in findings], [("B101", 1)])
        self.assertNotIn("do-not-return-this-value", json.dumps(items))
        self.assertEqual(items[-1]["scanner_status"], "completed")
        self.assertEqual(items[-1]["bandit_version"], "1.9.1")

    def test_clean_source_and_syntax_error(self):
        self.assertEqual(self.scan("name = 'example'")[-1]["count"], 0)
        items = self.scan("def unfinished(")
        self.assertEqual(items[1]["finding"]["rule"], "SYNTAX")
        self.assertEqual(items[-1]["scanner_status"], "skipped on syntax error")

    def test_would_not_execute_uploaded_code(self):
        self.assertEqual(self.scan("raise RuntimeError('not executed')")[-1]["scanner_status"], "completed")

    def test_upload_validation(self):
        self.assertEqual(self.client.post("/api/scan", content="x").status_code, 403)
        self.assertEqual(self.client.post("/api/scan", content=b"\xff", headers=self.headers).status_code, 400)
        self.assertEqual(self.client.post("/api/scan", content=b"x" * (MAX_BYTES + 1),
                                          headers=self.headers).status_code, 413)

    def test_ui_routes_and_host_validation(self):
        for path in ("/", "/ui.js", "/style.css"):
            self.assertEqual(self.client.get(path).status_code, 200)
        self.assertEqual(self.client.get("/", headers={"host": "untrusted.example"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
