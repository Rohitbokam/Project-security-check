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
  const profile = "https://github.com/Rohitbokam";
  const ascii = value => String(value).normalize("NFKD").replace(/[^ -~]/g, "?");
  const literal = value => "(" + ascii(value).replace(/[\\()]/g, "\\$&") + ")";
  const text = (x, y, value, size = 10, font = "F1", color = "0.10 0.17 0.25") =>
    color + " rg BT /" + font + " " + size + " Tf " + x + " " + y + " Td " + literal(value) + " Tj ET\n";
  const box = (x, y, w, h, color) => color + " rg " + [x, y, w, h].join(" ") + " re f\n";
  const wrap = value => ascii(value).match(/.{1,78}(?:\s|$)|.{1,78}/g) || [""];
  const {summary, findings} = report;
  const browserCheck = summary.scanner === "browser";
  const heading = summary.scanner_status === "completed" ? "Analysis completed" : "Bandit not run";
  const colors = {HIGH: "0.58 0.13 0.20", MEDIUM: "0.49 0.29 0.07", LOW: "0.07 0.35 0.46", ERROR: "0.58 0.13 0.20"};
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"
  ];
  const template = () =>
    box(0, 646, 612, 146, "0.06 0.12 0.19") +
    box(0, 642, 612, 4, "0.26 0.81 0.68") +
    text(40, 753, "DEFENSIVE SOURCE ANALYSIS", 10, "F2", "0.50 0.91 0.82") +
    text(40, 717, "Project Security Check", 29, "F2", "1 1 1") +
    text(40, 684, browserCheck ? "Browser Security Report" : "Python Security Report", 17, "F1", "0.83 0.90 0.94") +
    "0.50 0.91 0.82 RG 2.4 w 522 743 m 541 750 l 560 743 l 560 723 l 552 712 l 541 706 l 530 712 l 522 723 l h S\n" +
    "531 728 m 538 721 l 551 736 l S\n";

  const pages = [];
  let page = template();
  let y = 496;
  page += box(40, 530, 532, 84, "0.93 0.96 0.98") +
    text(54, 593, heading, 13, "F2") +
    text(54, 572, "Scanner: " + (browserCheck ? "Browser rules" : summary.bandit_version ? "Bandit " + summary.bandit_version : "Python syntax checker")) +
    text(54, 551, "UTC: " + (summary.scanned_at?.slice(0, 19).replace("T", " ") || "Not recorded")) +
    (browserCheck ? text(360, 551, summary.checked + " checked / " + summary.skipped + " skipped") : "") +
    text(360, 593, summary.count + (summary.count === 1 ? " finding" : " findings"), 13, "F2") +
    text(360, 572, summary.truncated ? "Partial listing" : "Full listing") +
    text(40, 507, "Findings", 14, "F2");

  function nextPage() {
    pages.push(page);
    page = template() + text(40, 603, "Findings continued", 14, "F2");
    y = 590;
  }

  for (const [severity, tool, rule, file, line, title, fix] of reportRows(report).slice(1)) {
    const lines = [
      ...wrap(title),
      ...wrap(tool + " / " + rule + "   |   " + file + ":" + (line || "?")),
      ...wrap(fix)
    ];
    const height = 36 + lines.length * 14;
    if (y - height < 76) nextPage();
    page += box(40, y - height, 532, height, "0.95 0.97 0.98") +
      box(40, y - height, 4, height, colors[severity] || "0.21 0.39 0.51") +
      text(55, y - 19, severity, 10, "F2", colors[severity]);
    lines.forEach((value, i) => { page += text(55, y - 37 - i * 14, value, 9.5, "F3"); });
    y -= height + 12;
  }
  if (!findings.length) page += text(40, 478, "No findings were reported for this input.");
  pages.push(page);

  const references = [];
  pages.forEach((content, i) => {
    const pageId = objects.length + 1;
    references.push(pageId + " 0 R");
    const stream = content + box(40, 68, 532, 1, "0.78 0.84 0.88") +
      text(40, 55, "Project maintainer: Rohit Bokam", 9, "F2") +
      text(40, 40, profile, 9, "F1", "0.05 0.31 0.48") +
      text(490, 55, "Page " + (i + 1) + " / " + pages.length, 9) +
      text(40, 24, "Potential findings only. Source snippets omitted. Not a security certification.", 8);
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Annots [" + (pageId + 2) + " 0 R] /Contents " + (pageId + 1) + " 0 R >>",
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
      "<< /Type /Annot /Subtype /Link /Rect [40 35 220 51] /Border [0 0 0] /A << /S /URI /URI " + literal(profile) + " >> >>");
  });
  objects[1] = "<< /Type /Pages /Kids [" + references.join(" ") + "] /Count " + pages.length + " >>";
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
