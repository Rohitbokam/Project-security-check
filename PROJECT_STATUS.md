# Project status

## Released features

- [Public dashboard](https://rohitbokam.github.io/project-security-check/): light responsive layout, original animated illustrations, and reduced-motion support. The checker starts empty and accepts selected UTF-8 files or pasted text. It shows progress based on files processed, exports PDF and JSON without raw source or matched values, and can clear the session. Findings can be filtered by file or rule. The comparison tool reads two browser JSON reports locally and compares counts by file name and rule. Version 2 reports include per-file coverage and exclude incomplete or missing files from comparisons; older reports display an explicit warning.
- Local Python workbench: syntax checks, actual Bandit results streamed from a loopback-only server, cancellation, severity counts, and PDF, CSV or JSON export. The branded PDF links to the maintainer's GitHub profile. Submitted source is never executed.
- Local HTTP header review: checks pasted values for four basic configuration observations without making network requests or echoing header values.
- Repository checks: Gitleaks with redacted output and pip-audit for pinned Linux runtime dependencies in GitHub Actions.

## Setup and verification

See the [README](README.md) for Windows, Linux, macOS, optional Docker, the live link, report usage and test commands. See [GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions) for current run results. The Docker build has not been verified.

## Limits

The public dashboard uses narrow heuristic rules, and the local Python workbench provides static analysis only. Both can miss issues or flag benign code. No active URL or API probing, remote scheduled scanning, public backend, multi-user authentication, persistent scan history, or runtime execution of submitted code. No AI service is used.
