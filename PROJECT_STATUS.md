# Project status

## Working features

- The public GitHub Pages dashboard checks selected UTF-8 files for likely secrets and risky project settings. It does not upload them.
- GitHub Actions runs Gitleaks on tracked repository files and saves a redacted JSON report.
- The local workbench checks Python syntax and runs Bandit on pasted source or one UTF-8 Python file (up to 128 KiB). It streams actual results, displays severity counts, and downloads PDF, CSV, or JSON reports. It never executes submitted code.
- The workbench reviews pasted HTTP response headers for four basic configuration observations. It does not request URLs, return pasted header values, or validate the full policy.
- The responsive UI includes an animated radar graphic and respects system reduced-motion settings. Progress comes from completed scanner work, not the animation.

## Run the local workbench

From the repository root, use Python 3.12. On Linux install the pinned runtime set. On Windows or another system use the direct requirements because platform dependencies can differ.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r local/requirements.lock
python -m uvicorn local.server:app --host 127.0.0.1 --port 8765 --no-proxy-headers --no-access-log
```

Open http://localhost:8765. On Windows, activate with `.venv\Scripts\Activate.ps1` and use `python -m pip install -r local/requirements.txt`.

Docker is optional. Build from the repository root and publish only to loopback:

```sh
docker build -f local/Dockerfile -t project-security-check .
docker run --rm --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  --cap-drop ALL --security-opt no-new-privileges --memory 256m --pids-limit 128 \
  -p 127.0.0.1:8765:8765 project-security-check
```

Keep the server local. It accepts same-origin requests only, retains no submitted source or reports, and does not offer multi-user authentication or isolation.

## Testing and release limits

- Run `node --test local/test_headers.cjs local/test_report.cjs` for offline header rules and report generation.
- Install `httpx==0.28.1` for tests, then run `python -m unittest local.test_server -v` for the real Bandit integration.
- Python CI tests the workbench and audits the Linux runtime lock with pip-audit. Check the latest [workflow result](https://github.com/Rohitbokam/project-security-check/actions/workflows/python-checks.yml) for findings or lookup errors; a timeout is not a clean audit. The Docker image build is not yet verified.
- GitHub Pages serves the browser-only checker. The Python workbench and its downloads require the local server.
- No active website or API testing, remote probes, exploited vulnerability verification, continuous remote scans, or publicly deployed backend. No AI integration, scan history, or general-purpose multi-language analysis. Findings can miss issues or flag benign code; inspect them before treating them as confirmed.
