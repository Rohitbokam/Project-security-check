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

const buildCoverageReport = (files, findings) => readReport(JSON.stringify({
  version: 2, files,
  checked: files.filter(file => file.status !== "skipped").length,
  skipped: files.filter(file => file.status === "skipped").length,
  capped: files.filter(file => file.status === "capped").length,
  findings
}));
const configFinding = (file, line = 1) => ({file, line, title: "Debug mode enabled"});

test("a file skipped in the newer review is not counted as a removed finding", () => {
  const older = buildCoverageReport([
    {name: "a.env", status: "checked"}, {name: "b.env", status: "checked"}
  ], [configFinding("a.env"), configFinding("b.env")]);
  const newer = buildCoverageReport([
    {name: "a.env", status: "checked"}, {name: "b.env", status: "skipped"}
  ], []);
  const result = compareReports(older, newer);
  assert.equal(result.removed, 1);
  assert.equal(result.comparableFiles, 1);
  assert.deepEqual(result.excludedFiles, ["b.env"]);
});

test("missing, new and capped files are excluded from the comparison", () => {
  const before = buildCoverageReport([
    {name: "old.env", status: "checked"}, {name: "capped.env", status: "capped"}
  ], [configFinding("old.env"), configFinding("capped.env")]);
  const after = buildCoverageReport([
    {name: "new.env", status: "checked"}, {name: "capped.env", status: "checked"}
  ], [configFinding("new.env")]);
  const result = compareReports(before, after);
  assert.deepEqual([result.added, result.removed, result.shared, result.comparableFiles], [0, 0, 0, 0]);
  assert.deepEqual(result.excludedFiles, ["capped.env", "new.env", "old.env"]);
});

test("version 2 report rejects duplicate names and findings from skipped or absent files", () => {
  assert.throws(() => buildCoverageReport([
    {name: "a.env", status: "checked"}, {name: "a.env", status: "checked"}
  ], []), /Invalid browser report/);
  assert.throws(() => buildCoverageReport([
    {name: "a.env", status: "checked"}, {name: "b.env", status: "skipped"}
  ], [configFinding("b.env")]), /Invalid browser report/);
  assert.throws(() => buildCoverageReport([{name: "a.env", status: "checked"}],
    [configFinding("missing.env")]), /Invalid browser report/);
});

test("legacy report comparisons explicitly mark unknown coverage", () => {
  const before = readReport(JSON.stringify({version: 1, checked: 1, skipped: 0, capped: 0,
    findings: [configFinding("a.env")]}));
  const after = buildCoverageReport([{name: "a.env", status: "checked"}], []);
  assert.equal(compareReports(before, after).hasCoverage, false);
});

const {checkText} = require("../app.js");
test("browser checks synthetic settings while ignoring comment and placeholder values", () => {
  const example = ["# debug=true", "debug=true", "allowed_origins='*'", "password=placeholder",
    "api_key=demo_only_not_a_real_value"].join("\n");
  const result = checkText(example);
  assert.deepEqual(result.findings.map(item => item.title), [
    "Debug mode enabled", "Wildcard CORS setting", "Possible hardcoded secret"
  ]);
  assert.doesNotMatch(JSON.stringify(result), /demo_only_not_a_real_value/);
});
test("browser findings cap is disclosed and exactly fifty matches are not truncated", () => {
  assert.equal(checkText(Array(50).fill("debug=true").join("\n")).truncated, false);
  const result = checkText(Array(51).fill("debug=true").join("\n"));
  assert.equal(result.findings.length, 50);
  assert.equal(result.truncated, true);
});
