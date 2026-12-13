# Project Security Check

[Open the public dashboard](https://rohitbokam.github.io/project-security-check/) to try the sample or check your own files for likely hardcoded credentials, private key markers, debug settings, and wildcard CORS. Files stay in your browser. No account, API key, or AI service is used.

## Run the local Python workbench

Check Python syntax, stream actual Bandit findings, and save a PDF, CSV, or JSON report. You can also paste HTTP response headers for a basic offline review. Nothing probes or contacts a target site. The local workbench never executes submitted source.

See [setup instructions, tests, and limits](PROJECT_STATUS.md). GitHub Pages hosts the browser-only dashboard. The Bandit workbench and its report downloads run on your own computer.

[GitHub Actions](https://github.com/Rohitbokam/project-security-check/actions) runs a repository secret check with Gitleaks and Python dependency audits with pip-audit. Reports are available as workflow artifacts when the tools complete.

These tools identify possible issues, not proof that a site or project is vulnerable or secure.
