# Case study: trustworthy offline change review

**Problem.** A defensive static review should not imply that a finding was fixed just because its file was absent or skipped on the second run. The original comparison counted findings by file and rule, but did not record which zero-finding files had actually been read.

**Change.** Browser report schema v2 records each selected filename and its checked, capped or skipped status. Comparisons are limited to fully checked files common to both reports. Missing, capped and skipped files are explicitly excluded. Earlier exports remain readable but have a visible unknown-coverage warning. Duplicate filenames are rejected, and invalid UTF-8 is skipped by a strict decoder rather than inferred from a replacement character.

## Reproducible synthetic case

Use the browser checker locally or via the Pages site. Create two files, both containing `debug=true`, named `a.env` and `b.env`. Scan and download JSON. Change a.env to `debug=false`; omit b.env from the second scan. Export the second report and compare the pair.

Expected and unit-test-verified: one removed observation, zero added observations, one common fully checked file and one excluded file (`b.env`). A skipped or capped b.env also remains excluded. These observations are heuristic, not proof of a repaired vulnerability. No private credential, live target or external service is needed.

## Architecture and data flow

- **Public Pages:** homepage → checker.html → app.js. Selected local files are decoded and evaluated by four narrow rules. The browser creates JSON (findings and coverage, no matched source values) and a PDF. Both comparisons and report rendering are offline; the page CSP disallows network connections.
- **Local Python workbench:** browser → same-device loopback FastAPI → syntax parser and isolated Bandit subprocess reading stdin → normalized streamed findings → browser exports. Submitted Python is not imported or executed. Pasted HTTP headers receive offline checks.
- **Repository quality checks:** GitHub Actions invokes Node tests, Python tests, dependency audit and redacted tracked-file secret review. These do not imply comprehensive security.

## Verification recorded for this change

| Check | Outcome |
|---|---|
| Node 24.24.0, `node --test local/test_headers.cjs local/test_report.cjs` | 15 passed, 0 failed |
| Python 3.12.16, pinned runtime dependencies and httpx in isolated virtual environment, `python -m unittest local.test_server -v` | 5 passed, 0 failed |
| Chromium end-to-end script, `python tests/browser_smoke.py` | Attempted; browser launch failed because Chromium executable is missing in the execution environment; not verified |
| Existing public endpoint | Not confirmed in the execution environment; network failure/404 observed |

Python test setup initially used a PYTHONPATH target; because the analyzer invokes Python with isolated mode (`-I`), that setup failed to locate Bandit. Rerunning in a proper virtual environment resolved the setup issue and all five tests passed.

To run the browser test, install Python Playwright and its Chromium runtime in a development environment (`python -m pip install playwright`, `python -m playwright install chromium`), then execute `python tests/browser_smoke.py` from the repo root. It launches only a temporary loopback file server and uses synthetic inputs, verifies exports, coverage display, clearing and absence of external page requests. A system browser may be selected with the CHROMIUM_PATH variable.

## Release notes

- Added coverage-aware comparison and legacy compatibility warnings.
- Added UTF-8 validation and duplicate filename handling.
- Added six unit regressions and an optional browser smoke test.
- Kept the local scanner, no-upload design and report redaction boundaries intact.

## Limitations and authorship

The public rules are narrow heuristics; neither that checker nor Bandit establishes safety. Filename matching is not content identity, and capped reviews or renamed files cannot support a reliable before/after conclusion. The web UI has no persistent review history, remote scanning or account management. No real-user adoption or production-scale usage has been measured. This maintenance update was implemented with AI coding assistance and validated as described; it does not claim unaided human authorship or production security assurance.
