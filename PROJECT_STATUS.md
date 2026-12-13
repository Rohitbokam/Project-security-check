# Project status

## Working today

- Public browser-only dashboard: checks selected text files for likely hardcoded secrets, private key markers, debug mode, and wildcard CORS. Files stay in the browser.
- Repository secret scan: GitHub Actions ran Gitleaks 8.30.1 in a container and produced a redacted JSON artifact.
- Local Python analyzer: checks syntax and runs Bandit 1.9.1 on one UTF-8 Python file (128 KiB max). The browser shows actual completed stages and findings and downloads a JSON report. Uploaded source is passed as scanner input, never run.

## Run the local analyzer

From the repository root, use Python 3.12. Create a virtual environment and activate it, or use its Python executable directly.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r local/requirements.txt
python -m uvicorn local.server:app --host 127.0.0.1 --port 8765 --no-proxy-headers --no-access-log
```

Open http://localhost:8765. On Windows, activate with `.venv\Scripts\Activate.ps1`. For Docker, build from the repository root and publish only to loopback:

```sh
docker build -f local/Dockerfile -t project-security-check .
docker run --rm --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  --cap-drop ALL --security-opt no-new-privileges --memory 256m --pids-limit 128 \
  -p 127.0.0.1:8765:8765 project-security-check
```

The app accepts same-origin requests on localhost and 127.0.0.1. It does not retain source or reports. Keep it local; this is not a hardened multi-user upload service.

## Tests and deployment
- Dependency audit: pip-audit 2.10.1 queried the Python Packaging Advisory Database via PyPI. It reported no known advisories for the three packages explicitly pinned in local/requirements.txt at the time of testing. GitHub Actions can repeat this check and publish JSON. Transitive packages are not covered by this check.

- Live GitHub Pages sample: two files checked, three expected findings.
- GitHub Actions: repository Gitleaks run succeeded and published a redacted report.
- Local application: five integration tests passed using the real Bandit package. Tests cover a finding and redaction, clean source, syntax errors, non-execution, request validation, and UI routes. Run `python -m pip install httpx`, then `python -m unittest local.test_server -v`.
- Dockerfile provided; image build not verified in the development environment because Docker was unavailable.
- Pages hosts the static dashboard. The Python backend is local only and has not been deployed publicly.

## Not implemented

- Dependency scans beyond the three direct Python pins, infrastructure scans, history and reporting formats beyond JSON, GitHub user authentication, scheduled scans, and a shared backend.
- No autonomous URL or API exploitation, remote target probing, or credential testing. No AI integrations.
- These checks can miss issues and can produce false positives. Review findings before treating them as security defects.

Next defensive stage: audit fully locked transitive dependencies and bring the audit results into the dashboard.
