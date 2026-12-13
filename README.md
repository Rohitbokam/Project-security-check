# Project Security Check

[Open the live dashboard](https://rohitbokam.github.io/project-security-check/) · [Project status](PROJECT_STATUS.md) · [GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions)

Project Security Check is a defensive code-review tool. It has two parts: a lightweight checker you can use in your browser, and a Python workbench that runs on your computer. Neither needs an account, API key, or AI service.

## Use the browser checker

1. Open the [live dashboard](https://rohitbokam.github.io/project-security-check/) and select **Open the checker**.
2. Select up to 50 UTF-8 source or configuration files (1 MiB each) and select **Check selected files**. Or expand **Paste source or settings instead** and select **Check pasted text**.
3. Read the finding locations and suggested fixes. Select **Download JSON** to save the results, or **Clear session** to clear the inputs and results from the page.

Only your browser reads the content. The JSON contains file labels, line numbers, rule names, suggested fixes and counts, not matched lines or credential values. Review file labels before sharing a report. Files over the size limit or unreadable text are skipped. Each file is capped at 50 findings.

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

- Run `node --test local/test_headers.cjs local/test_report.cjs` for the header and report tests.
- With the virtual environment active, install `httpx==0.28.1`, then run `python -m unittest local.test_server -v` for the server and Bandit tests.
- [GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions) runs Gitleaks for tracked repository files and pip-audit for the pinned Linux runtime dependencies. Check the run and artifacts; a failed lookup is not a clean audit.
- GitHub Pages hosts only the browser checker. Bandit and the PDF/CSV exports are local only. The local server has no multi-user authentication; keep it bound to loopback. There are no active URL scans, exploit checks, public backend, or persistent scan history.
- Findings need review. No findings does not mean the project is secure.

Maintained by [Rohit Bokam](https://github.com/Rohitbokam).
