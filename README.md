# Project Security Check

[Open the dashboard](https://rohitbokam.github.io/project-security-check/) and try the sample or select project files. Findings appear as each file is checked. The browser does not upload files or display matched credentials. No account, API key, or AI service is used.

## What works now

- Checks selected UTF-8 files for likely hardcoded credentials, private key markers, debug mode and wildcard CORS.
- Shows the filename, line and a suggested fix without displaying the matched value.
- Runs directly on GitHub Pages.

## Limits

This release is a local-file checker, not a production scanner backend. It does not probe websites or APIs, execute uploaded code, check dependencies against advisory databases, or guarantee that a project is secure. There are no placeholders for features that have not been implemented.

## Analyze Python on your own computer

The optional local analyzer uses Python's parser and Bandit. It streams progress and findings to a small browser UI, with JSON export. See [project status and installation instructions](PROJECT_STATUS.md). The public Pages site does not run this backend.

The [repository secret scan](https://github.com/Rohitbokam/project-security-check/actions/workflows/secret-scan.yml) runs Gitleaks on the tracked files. Download the redacted JSON report from a completed run under **Artifacts**.
