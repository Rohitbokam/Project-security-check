import ast
import asyncio
import json
import sys
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).parent
MAX_BYTES = 128 * 1024
LOCAL_ORIGINS = {"http://127.0.0.1:8765", "http://localhost:8765"}
scan_lock = asyncio.Lock()
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.middleware("http")
async def browser_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
        "base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    )
    return response


@app.get("/")
async def home():
    return FileResponse(ROOT / "index.html")


@app.get("/ui.js")
async def javascript():
    return FileResponse(ROOT / "ui.js", media_type="text/javascript")


@app.get("/report.js")
async def report_javascript():
    return FileResponse(ROOT / "report.js", media_type="text/javascript")


@app.get("/headers.js")
async def header_javascript():
    return FileResponse(ROOT / "headers.js", media_type="text/javascript")


@app.get("/style.css")
async def stylesheet():
    return FileResponse(ROOT.parent / "style.css", media_type="text/css")


def event(kind, **data):
    return "data: " + json.dumps({"type": kind, **data}) + "\n\n"


def normalize(issue):
    rule = issue["test_id"]
    url = issue.get("more_info", "")
    if urlparse(url).netloc != "bandit.readthedocs.io" or not url.startswith("https://"):
        url = "https://bandit.readthedocs.io/"
    return {
        "tool": "Bandit",
        "rule": rule,
        "title": issue["test_name"].replace("_", " "),
        "file": "submitted.py",
        "line": issue["line_number"],
        "severity": issue["issue_severity"],
        "confidence": issue["issue_confidence"],
        "cwe": issue.get("issue_cwe", {}).get("id"),
        "documentation": url,
        "remediation": "Review the rule guidance and confirm whether it applies here.",
    }


async def bandit(source):
    # The scanner parses stdin as Python. The source is never imported or executed.
    proc = await asyncio.create_subprocess_exec(
        sys.executable, "-I", "-m", "bandit", "-q", "--ignore-nosec", "-f", "json", "-",
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL, cwd=ROOT,
    )
    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(source), timeout=15)
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
    if proc.returncode not in (0, 1):
        raise RuntimeError("Scanner exited unexpectedly")
    report = json.loads(stdout)
    if report.get("errors") or not isinstance(report.get("results"), list):
        raise RuntimeError("Scanner did not complete")
    results = report["results"]
    return [normalize(issue) for issue in results[:250]], len(results)


async def scan(source):
    try:
        yield event("progress", completed=0, total=2, message="Checking Python syntax.")
        try:
            ast.parse(source.decode("utf-8"), filename="submitted.py")
        except SyntaxError as error:
            yield event("finding", finding={
                "tool": "Python", "rule": "SYNTAX", "title": "Invalid Python syntax",
                "file": "submitted.py", "line": error.lineno, "severity": "ERROR",
                "remediation": "Correct the syntax and scan again.",
            })
            yield event("done", count=1, truncated=False, scanner_status="skipped on syntax error")
            return
        yield event("progress", completed=1, total=2,
                    message=f"Bandit {version('bandit')} is analyzing the source.")
        findings, count = await bandit(source)
        for finding in findings:
            yield event("finding", finding=finding)
        yield event("progress", completed=2, total=2, message="Analysis complete.")
        yield event("done", count=count, truncated=count > len(findings),
                    scanner_status="completed", bandit_version=version("bandit"),
                    scanned_at=datetime.now(timezone.utc).isoformat())
    except TimeoutError:
        yield event("error", message="The scanner timed out. Try a smaller file.")
    except (ValueError, OSError, RuntimeError, KeyError):
        yield event("error", message="Bandit did not complete. No scan result was saved.")
    finally:
        scan_lock.release()


async def read_source(request):
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Maximum source size is 128 KiB.")
        body.extend(chunk)
    return bytes(body)


@app.post("/api/scan")
async def start_scan(request: Request):
    if request.headers.get("origin") not in LOCAL_ORIGINS:
        raise HTTPException(403, "Open the dashboard from the local server.")
    if request.headers.get("content-type", "").split(";", 1)[0] != "text/plain":
        raise HTTPException(415, "Send UTF-8 Python source as text/plain.")
    if scan_lock.locked():
        raise HTTPException(429, "A scan is already running.")
    await scan_lock.acquire()
    try:
        source = await asyncio.wait_for(read_source(request), timeout=10)
        if not source.strip():
            raise HTTPException(400, "Provide Python source first.")
        try:
            source.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(400, "Source must be UTF-8.") from None
        return StreamingResponse(scan(source), media_type="text/event-stream")
    except TimeoutError:
        scan_lock.release()
        raise HTTPException(408, "Upload timed out.") from None
    except BaseException:
        scan_lock.release()
        raise
