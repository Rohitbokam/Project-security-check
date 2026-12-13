function reportRows(report) {
  const keys = ["severity", "tool", "rule", "file", "line", "title", "remediation"];
  return [keys, ...report.findings.map(finding => keys.map(key => finding[key] ?? ""))];
}

function csvReport(report) {
  return reportRows(report).map(row => row.map(value => {
    let cell = String(value);
    if (/^\s*[=+@-]|^[\t\r\n]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n") + "\r\n";
}

function pdfReport(report) {
  const ascii = value => String(value).normalize("NFKD").replace(/[^ -~]/g, "?");
  const wrap = value => ascii(value).match(/.{1,86}(?:\s|$)|.{1,86}/g) || [""];
  const rows = [
    "Project Security Check | Python report",
    "Scanner: " + report.summary.scanner_status,
    "Tool: Bandit " + (report.summary.bandit_version || "not run"),
    "UTC: " + (report.summary.scanned_at || "not recorded"),
    "Findings: " + report.summary.count + (report.summary.truncated ? " (partial listing)" : ""),
    "Potential findings only. Source snippets are omitted.", ""
  ];
  for (const [severity, tool, rule, file, line, title, fix] of reportRows(report).slice(1)) {
    rows.push(...wrap("[" + severity + "] " + tool + " " + rule + " | " + file + ":" + (line || "?") + " | " + title),
      ...wrap(fix), "");
  }
  const pages = [];
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"];
  for (let start = 0; start < rows.length; start += 47) {
    const lines = rows.slice(start, start + 47);
    const page = objects.length + 1;
    pages.push(page + " 0 R");
    const escape = line => ascii(line).replace(/[\\()]/g, "\\$&");
    const stream = "BT /F1 10 Tf 14 TL 40 745 Td\n" +
      lines.map(line => "(" + escape(line) + ") Tj T*").join("\n") + "\nET\n";
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (page + 1) + " 0 R >>",
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream");
  }
  objects[1] = "<< /Type /Pages /Kids [" + pages.join(" ") + "] /Count " + pages.length + " >>";
  const offsets = [];
  let pdf = "%PDF-1.4\n";
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  return pdf + "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
}

if (typeof module !== "undefined") module.exports = {csvReport, pdfReport};
