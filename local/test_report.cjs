const {test} = require("node:test");
const assert = require("node:assert/strict");
const {csvReport, pdfReport} = require("./report.js");

const report = {
  summary: {scanner_status: "completed", count: 2, bandit_version: "test"},
  findings: [
    {severity: "LOW", tool: "Bandit", rule: "B101", file: "submitted.py", line: 4, title: 'Check "assert"', remediation: "Review (assert)."},
    {severity: "HIGH", tool: "Example", rule: "RULE", file: "sample.py", title: "=example"}
  ]
};

test("CSV quotes values and prevents spreadsheet formula evaluation", () => {
  const csv = csvReport(report);
  assert(csv.includes('"Check ""assert"""'));
  assert(csv.includes('"\'=example"'));
});

test("PDF escapes text, paginates and points to accurate object offsets", () => {
  const pdf = pdfReport({...report, findings: Array(60).fill(report.findings[0])});
  assert(pdf.startsWith("%PDF-"));
  assert(pdf.includes("Review \\(assert\\)."));
  assert(Number(pdf.match(/\/Count (\d+)/)[1]) > 1);
  const offset = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(offset, offset + 4), "xref");
  for (const [index, entry] of [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].entries()) {
    assert(pdf.slice(Number(entry[1])).startsWith((index + 1) + " 0 obj"));
  }
});

const { readReport, compareReports } = require("../app.js");

test("browser reports compare counts without treating moved lines as changes", () => {
  const finding = {file: "config.env", line: 1, title: "Debug mode enabled"};
  const build = findings => readReport(JSON.stringify({version: 1, checked: 1, skipped: 0, capped: 0, findings}));
  const older = build([finding, {...finding, title: "Wildcard CORS setting"}]);
  const newer = build([{...finding, line: 8}, {...finding, title: "Possible hardcoded secret"}]);
  const result = compareReports(older, newer);
  assert.deepEqual([result.added, result.removed, result.shared], [1, 1, 1]);
  assert.equal(result.rows.length, 2);
  assert.throws(() => build([{...finding, title: "unknown rule"}]), /Invalid browser report/);
  assert.throws(() => readReport('{"findings":[]}'), /Invalid browser report/);
});

test("browser PDF labels its checker and retains the maintainer link", () => {
  const pdf = pdfReport({summary: {scanner: "browser", scanner_status: "completed", count: 0, checked: 1, skipped: 0}, findings: []});
  assert.match(pdf, /Browser Security Report/);
  assert.match(pdf, /Browser rules/);
  assert.ok(pdf.includes("1 checked / 0 skipped"));
  assert.ok(pdf.includes("https://github.com/Rohitbokam"));
  assert.doesNotMatch(pdf, /Python Security Report/);
});

test("comparison tracks repeated findings and accepts prior browser exports", () => {
  const finding = {file: "config.env", line: 1, title: "Debug mode enabled"};
  const report = {checked: 1, skipped: 0, capped: 0, findings: [finding]};
  const older = readReport(JSON.stringify(report));
  const newer = readReport(JSON.stringify({...report, findings: [finding, {...finding, line: 2}]}));
  const result = compareReports(older, newer);
  assert.deepEqual([result.added, result.removed, result.shared], [1, 0, 1]);
  assert.deepEqual(result.rows.map(({older, newer}) => [older, newer]), [[1, 2]]);
});
