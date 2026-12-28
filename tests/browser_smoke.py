"""Run a safe Chromium smoke test against a local checkout.

Requires playwright for Python and its Chromium browser (or CHROMIUM_PATH).
"""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT)) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
            page = browser.new_page()
            errors = []
            outside = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            base = f"http://127.0.0.1:{server.server_port}"
            page.on("request", lambda request: outside.append(request.url) if not request.url.startswith(base) else None)
            page.goto(base)
            page.get_by_role("link", name="Open the checker").first.click()
            expect(page.locator("#status")).to_have_text("Nothing checked yet.")
            page.locator("#files").set_input_files([
                {"name": "a.env", "mimeType": "text/plain", "buffer": b"debug=true\n"},
                {"name": "b.env", "mimeType": "text/plain", "buffer": b"debug=true\n"},
            ])
            page.locator("#scan").click()
            expect(page.locator("#status")).to_contain_text("2 checked")
            with page.expect_download() as export:
                page.locator("#export").click()
            older = export.value.path().read_bytes()
            before = json.loads(older)
            assert before["version"] == 2 and len(before["findings"]) == 2
            page.locator("#files").set_input_files([
                {"name": "a.env", "mimeType": "text/plain", "buffer": b"debug=false\n"},
                {"name": "b.env", "mimeType": "text/plain", "buffer": b"\xff"},
            ])
            page.locator("#scan").click()
            expect(page.locator("#status")).to_contain_text("1 checked · 1 skipped · 0 findings")
            with page.expect_download() as export:
                page.locator("#export").click()
            newer = export.value.path().read_bytes()
            page.locator("#older-report").set_input_files({"name": "older.json", "mimeType": "application/json", "buffer": older})
            page.locator("#newer-report").set_input_files({"name": "newer.json", "mimeType": "application/json", "buffer": newer})
            page.locator("#compare-reports").click()
            expect(page.locator("#comparison-status")).to_contain_text("1 only in older")
            expect(page.locator("#comparison-status")).to_contain_text("Excluded 1 missing, skipped or capped files: b.env.")
            with page.expect_download() as export:
                page.locator("#export-pdf").click()
            assert export.value.path().read_bytes().startswith(b"%PDF-")
            page.locator("#clear").click()
            expect(page.locator("#status")).to_have_text("Nothing checked yet.")
            expect(page.locator("#export")).to_be_disabled()
            expect(page.locator("#comparison-status")).to_be_empty()
            assert not errors, errors
            assert not outside, outside
            browser.close()
            print("PASS: homepage, review, JSON, coverage comparison, PDF, clear, no page errors or external requests")
    finally:
        server.shutdown()
