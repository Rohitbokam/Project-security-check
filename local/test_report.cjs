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
