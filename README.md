# Project Security Check

[Project homepage](https://rohitbokam.github.io/project-security-check/) · [Open the checker directly](https://rohitbokam.github.io/project-security-check/checker.html) · [Project status](PROJECT_STATUS.md) · [Case study and verification](CASE_STUDY.md) · [GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions)

Project Security Check is a defensive code-review tool. It has two parts: a lightweight checker you can use in your browser, and a Python workbench that runs on your computer. Neither needs an account, API key, or AI service.

## Use the browser checker

1. Open the [project homepage](https://rohitbokam.github.io/project-security-check/) and select **Open the checker**, or go directly to the [workspace](https://rohitbokam.github.io/project-security-check/checker.html).
2. Select up to 50 UTF-8 source or configuration files (1 MiB each) and select **Check selected files**. Or expand **Paste source or settings instead** and select **Check pasted text**.
3. Filter by file name or rule to focus the on-screen list. **Download PDF** and **Download JSON** always include the full report. **Clear session** clears the current inputs, findings and comparison from the page.
4. Under **Compare reports**, pick an older and a newer JSON export from the browser dashboard (up to 8 MiB each). Version 2 reports record each selected file’s coverage status. The comparison counts occurrences by file name and rule, ignoring line shifts, and excludes files not fully checked in both reports. Older reports remain readable but display a coverage warning. Keep names unique and review the same files both times. A finding missing from the newer report is not proof of a fix; a file may have been skipped, renamed or excluded. Local Bandit JSON uses a different format.

Only your browser reads the content. The PDF includes a scan summary and a clickable maintainer credit. The JSON contains file labels, line numbers, rule names, suggested fixes and counts, not matched lines or credential values. Review file labels before sharing a report. Files over the size limit or unreadable text are skipped, and their file labels and status are included in version 2 JSON. Duplicate file names in a single review are rejected to avoid ambiguous comparisons. Each file is capped at 50 findings.

To serve the same dashboard locally, run the following from the repository root and open [localhost:8000](http://localhost:8000/). This only serves the static checker; it does not start Bandit. Use a checkout containing no private local data, since the development server exposes files under its serving directory to your own computer.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

## Run the Python workbench

Install Git and Python 3.12. Open a terminal or PowerShell, then get the project:

```sh
git clone https://github.com/Rohitbokam/project-security-check.git
cd project-security-check
```

### Windows (PowerShell)

These commands use the virtual environment's Python directly, so you do not need to change PowerShell's script policy.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r local/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn local.server:app --host 127.0.0.1 --port 8765 --no-proxy-headers --no-access-log
```

### Linux or macOS

The lock file pins Linux runtime dependencies. On macOS, use `local/requirements.txt` instead of `local/requirements.lock`.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r local/requirements.lock
.venv/bin/python -m uvicorn local.server:app --host 127.0.0.1 --port 8765 --no-proxy-headers --no-access-log
```

### Use the workbench

1. Open **[http://localhost:8765](http://localhost:8765/)** on the same computer. Leave the terminal running.
2. Paste Python source or select one UTF-8 `.py` file (128 KiB max). Select **Check source**. The workbench parses Python syntax and streams actual Bandit findings. It never imports or runs submitted code.
3. Once the run completes, download **PDF**, **CSV**, or **JSON**. The PDF includes the project name, status, findings, and a link to the maintainer's GitHub profile.
4. To review HTTP headers, paste headers you've already captured into the header checker. It never contacts the source site. The checks cover the presence or basic configuration of CSP, HSTS, Referrer-Policy, and X-Content-Type-Options.
5. Press **Ctrl+C** in the terminal to stop the server. Inputs and reports aren't stored by the server.

If port 8765 is busy, choose another unused port in the command and open the same port in your browser. If `py -3.12` or `python3.12` is missing, install Python 3.12 first. If imports fail, install the requirements using the same virtual environment's Python and run from the repository root.

### Optional: Docker

From the repository root, build and publish only to your computer's loopback interface. The Docker build is not verified in this release.

```sh
docker build -f local/Dockerfile -t project-security-check .
docker run --rm --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges --memory 256m --pids-limit 128 -p 127.0.0.1:8765:8765 project-security-check
```

## Tests and scope

See [CASE_STUDY.md](CASE_STUDY.md) for the synthetic before/after example, architecture, reproducible checks and validation boundaries.

- Run `node --test local/test_headers.cjs local/test_report.cjs` for header checks, PDF generation, browser rules and report coverage comparison.
- With the virtual environment active, install `httpx==0.28.1`, then run `python -m unittest local.test_server -v` for the server and Bandit tests.
- [GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions) runs Gitleaks for tracked repository files and pip-audit for the pinned Linux runtime dependencies. Check the run and artifacts; a failed lookup is not a clean audit.
- GitHub Pages hosts only the browser checker. Bandit analysis, Python-specific PDFs, and CSV exports run in the local workbench. The public checker exports its own PDF and JSON. The local server has no multi-user authentication; keep it bound to loopback. There are no active URL scans, exploit checks, public backend, or persistent scan history.
- Findings need review. No findings does not mean the project is secure.

Maintained by [Rohit Bokam](https://github.com/Rohitbokam).
