const rules = [
  {
    title: "Private key marker",
    matches: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,
    fix: "Remove the key from the project. If it was shared or committed, revoke or rotate it."
  },
  {
    title: "Possible hardcoded secret",
    matches: /\b(?:api[_-]?key|password|secret|(?:access|auth)[_-]?token)["']?\s*[:=]\s*["']?([^\s"'#,;)}]+)/i,
    fix: "Move credentials to an environment variable or secret store. Rotate any real credential that was shared."
  },
  {
    title: "Debug mode enabled",
    matches: /^\s*["']?(?:app[_-])?debug["']?\s*[:=]\s*["']?(?:true|1|on)(?:["'\s,#;}]|$)/i,
    fix: "Disable debug mode for production. Keep detailed errors in private logs."
  },
  {
    title: "Wildcard CORS setting",
    matches: /(?:access-control-allow-origin|allowed[_ -]?origins|cors[_ -]?origin)\s*["']?\s*[:=]\s*\[?\s*["']?\*(?:["'\s,;\]}]|$)/i,
    fix: "For private APIs, allow only the specific origins that need access."
  }
];

function checkText(text) {
  const findings = [];
  let truncated = false;

  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (/^\s*(#|\/\/|\/\*|<!--)/.test(line)) continue;
    for (const rule of rules) {
      const match = line.match(rule.matches);
      if (!match) continue;
      if (match[1] && /^(?:<|\$|process\.|os\.|import\.|getenv\b|null$|false$|true$|your[_-]|replace[_-]|example[_-]|changeme$|placeholder$)/i.test(match[1])) continue;
      if (findings.length === 50) {
        truncated = true;
        break;
      }
      findings.push({ line: index + 1, title: rule.title, fix: rule.fix });
    }
    if (truncated) break;
  }

  return { findings, truncated };
}

function ruleId(title) {
  return "R" + (rules.findIndex(rule => rule.title === title) + 1);
}

function readReport(text) {
  const report = JSON.parse(text);
  if (!report || ![1, undefined].includes(report.version) ||
      ![report.checked, report.skipped, report.capped].every(n => Number.isInteger(n) && n >= 0 && n <= 50) ||
      !report.checked || report.checked + report.skipped > 50 || report.capped > report.checked ||
      !Array.isArray(report.findings) || report.findings.length > report.checked * 50 ||
      !report.findings.every(item => item && typeof item.file === "string" && item.file.length <= 512 &&
        item.file.length > 0 && Number.isSafeInteger(item.line) && item.line > 0 && ruleId(item.title) !== "R0")) {
    throw new Error("Invalid browser report");
  }
  return report;
}

function compareReports(before, after) {
  const groups = new Map();
  for (const [findings, side] of [[before.findings, "older"], [after.findings, "newer"]]) {
    for (const { file, title } of findings) {
      const key = JSON.stringify([file, title]);
      if (!groups.has(key)) groups.set(key, { file, title, older: 0, newer: 0 });
      groups.get(key)[side]++;
    }
  }
  const result = { added: 0, removed: 0, shared: 0, rows: [] };
  for (const row of groups.values()) {
    result.added += Math.max(0, row.newer - row.older);
    result.removed += Math.max(0, row.older - row.newer);
    result.shared += Math.min(row.newer, row.older);
    if (row.older !== row.newer) result.rows.push(row);
  }
  return result;
}

if (typeof module !== "undefined") module.exports = { checkText, readReport, compareReports };

if (typeof document !== "undefined") {
  const byId = id => document.getElementById(id);
  const files = byId("files");
  const scan = byId("scan");
  const source = byId("source");
  const checkPaste = byId("check-paste");
  const clear = byId("clear");
  const progress = byId("progress");
  const status = byId("status");
  const list = byId("findings");
  const exportReport = byId("export");
  const exportPdf = byId("export-pdf");
  const filter = byId("findings-filter");
  const filterStatus = byId("filter-status");
  const olderFile = byId("older-report");
  const newerFile = byId("newer-report");
  const compare = byId("compare-reports");
  const comparison = byId("comparison");
  const comparisonStatus = byId("comparison-status");
  let report;

  function showFinding(name, finding) {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    heading.textContent = finding.title;
    item.append(heading, name + ":" + finding.line + " · " + finding.fix);
    list.append(item);
  }

  function renderFindings() {
    if (!filter || !report) return;
    const query = filter.value.trim().toLowerCase();
    const visible = report.findings.filter(item =>
      item.file.toLowerCase().includes(query) || item.title.toLowerCase().includes(query));
    list.replaceChildren();
    visible.forEach(item => showFinding(item.file, item));
    filterStatus.textContent = "Showing " + visible.length + " of " + report.findings.length + " findings.";
  }

  function resetResults() {
    report = null;
    list.replaceChildren();
    progress.max = 1;
    progress.value = 0;
    status.textContent = "Nothing checked yet.";
    if (exportReport) exportReport.disabled = true;
    if (exportPdf) exportPdf.disabled = true;
    if (filter) {
      filter.value = "";
      filter.disabled = true;
      filterStatus.textContent = "";
    }
  }

  async function review(selection) {
    resetResults();
    if (!selection.length || selection.length > 50) {
      status.textContent = "Choose between 1 and 50 files.";
      return;
    }
    const controls = [scan, files, source, checkPaste, clear].filter(Boolean);
    controls.forEach(control => control.disabled = true);
    const results = { version: 1, checked: 0, skipped: 0, capped: 0, findings: [] };
    progress.max = selection.length;
    try {
      for (const file of selection) {
        status.textContent = "Checking " + (progress.value + 1) + " of " + selection.length + "…";
        await new Promise(resolve => setTimeout(resolve, 0));
        try {
          if (file.size > 1048576) throw new Error("Large file");
          const text = await file.text();
          if (text.includes(String.fromCharCode(0)) || text.includes("�")) throw new Error("Not UTF-8 text");
          const result = checkText(text);
          for (const finding of result.findings) {
            showFinding(file.name, finding);
            results.findings.push({ file: file.name, ...finding });
          }
          results.capped += Number(result.truncated);
          results.checked++;
        } catch {
          results.skipped++;
        }
        progress.value = results.checked + results.skipped;
      }
      status.textContent = results.checked + " checked · " + results.skipped + " skipped · " + results.findings.length + " findings" +
        (results.capped ? " · " + results.capped + " reached the 50-findings limit" : "") + ".";
      if (results.checked) {
        report = { ...results, scannedAt: new Date().toISOString() };
        if (exportReport) exportReport.disabled = false;
        if (exportPdf) exportPdf.disabled = typeof pdfReport !== "function";
        if (filter) filter.disabled = !report.findings.length;
        renderFindings();
      }
    } finally {
      controls.forEach(control => control.disabled = false);
    }
  }

  scan.addEventListener("click", () => review(Array.from(files.files)));
  checkPaste?.addEventListener("click", () => {
    if (!source.value.trim()) {
      resetResults();
      status.textContent = "Paste some source or config text first.";
      return;
    }
    review([new File([source.value], "pasted-text")]);
  });
  clear?.addEventListener("click", () => {
    files.value = source.value = "";
    resetResults();
    if (olderFile) {
      olderFile.value = newerFile.value = "";
      resetComparison();
    }
  });
  filter?.addEventListener("input", renderFindings);

  function download(content, type, name) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportReport?.addEventListener("click", () => {
    if (report) download(JSON.stringify(report, null, 2), "application/json", "project-security-findings.json");
  });
  exportPdf?.addEventListener("click", () => {
    if (!report || typeof pdfReport !== "function") return;
    const summary = {
      scanner: "browser", scanner_status: "completed", scanned_at: report.scannedAt,
      checked: report.checked, skipped: report.skipped, count: report.findings.length,
      truncated: Boolean(report.capped || report.skipped)
    };
    const findings = report.findings.map(item => ({
      ...item, tool: "Static review", rule: ruleId(item.title),
      severity: "REVIEW", remediation: item.fix
    }));
    download(pdfReport({ summary, findings }), "application/pdf", "project-security-report.pdf");
  });

  function resetComparison() {
    comparison.replaceChildren();
    comparisonStatus.textContent = "";
  }

  for (const file of [olderFile, newerFile]) file?.addEventListener("change", resetComparison);
  compare?.addEventListener("click", async () => {
    resetComparison();
    const older = olderFile.files[0], newer = newerFile.files[0];
    if (!older || !newer) {
      comparisonStatus.textContent = "Choose an older and a newer dashboard JSON report.";
      return;
    }
    const controls = [compare, olderFile, newerFile, clear].filter(Boolean);
    controls.forEach(control => control.disabled = true);
    try {
      const [before, after] = await Promise.all([older, newer].map(async file => {
        if (file.size > 8 * 1024 * 1024) throw new Error("Report too large");
        return readReport(await file.text());
      }));
      const result = compareReports(before, after);
      comparisonStatus.textContent = result.added + " only in newer · " + result.removed +
        " only in older · " + result.shared + " in both.";
      if (before.skipped || after.skipped || before.capped || after.capped) {
        comparisonStatus.textContent += " At least one report has skipped or capped files.";
      }
      for (const { file, title, older, newer } of result.rows) {
        const item = document.createElement("li");
        item.textContent = file + " · " + title + ": " + older + " older → " + newer + " newer";
        comparison.append(item);
      }
    } catch {
      comparisonStatus.textContent = "Use two browser dashboard JSON exports under 8 MiB each.";
    } finally {
      controls.forEach(control => control.disabled = false);
    }
  });
}
const rules = [
  {
    title: "Private key marker",
    matches: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,
    fix: "Remove the key from the project. If it was shared or committed, revoke or rotate it."
  },
  {
    title: "Possible hardcoded secret",
    matches: /\b(?:api[_-]?key|password|secret|(?:access|auth)[_-]?token)["']?\s*[:=]\s*["']?([^\s"'#,;)}]+)/i,
    fix: "Move credentials to an environment variable or secret store. Rotate any real credential that was shared."
  },
  {
    title: "Debug mode enabled",
    matches: /^\s*["']?(?:app[_-])?debug["']?\s*[:=]\s*["']?(?:true|1|on)(?:["'\s,#;}]|$)/i,
    fix: "Disable debug mode for production. Keep detailed errors in private logs."
  },
  {
    title: "Wildcard CORS setting",
    matches: /(?:access-control-allow-origin|allowed[_ -]?origins|cors[_ -]?origin)\s*["']?\s*[:=]\s*\[?\s*["']?\*(?:["'\s,;\]}]|$)/i,
    fix: "For private APIs, allow only the specific origins that need access."
  }
];

function checkText(text) {
  const findings = [];
  let truncated = false;

  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (/^\s*(#|\/\/|\/\*|<!--)/.test(line)) continue;
    for (const rule of rules) {
      const match = line.match(rule.matches);
      if (!match) continue;
      if (match[1] && /^(?:<|\$|process\.|os\.|import\.|getenv\b|null$|false$|true$|your[_-]|replace[_-]|example[_-]|changeme$|placeholder$)/i.test(match[1])) continue;
      if (findings.length === 50) {
        truncated = true;
        break;
      }
      findings.push({ line: index + 1, title: rule.title, fix: rule.fix });
    }
    if (truncated) break;
  }

  return { findings, truncated };
}

if (typeof module !== "undefined") module.exports = { checkText };

if (typeof document !== "undefined") {
  const byId = id => document.getElementById(id);
  const files = byId("files");
  const scan = byId("scan");
  const source = byId("source");
  const checkPaste = byId("check-paste");
  const clear = byId("clear");
  const progress = byId("progress");
  const status = byId("status");
  const list = byId("findings");
  const exportReport = byId("export");
  let report;
  byId("demo")?.remove();

  function showFinding(name, finding) {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    heading.textContent = finding.title;
    item.append(heading, name + ":" + finding.line + " · " + finding.fix);
    list.append(item);
  }

  function resetResults() {
    report = null;
    list.replaceChildren();
    progress.max = 1;
    progress.value = 0;
    status.textContent = "Nothing checked yet.";
    if (exportReport) exportReport.disabled = true;
  }

  async function review(selection) {
    resetResults();
    if (!selection.length || selection.length > 50) {
      status.textContent = "Choose between 1 and 50 files.";
      return;
    }
    const controls = [scan, files, source, checkPaste, clear].filter(Boolean);
    controls.forEach(control => control.disabled = true);
    const results = { checked: 0, skipped: 0, capped: 0, findings: [] };
    progress.max = selection.length;
    try {
      for (const file of selection) {
        status.textContent = "Checking " + (progress.value + 1) + " of " + selection.length + "…";
        await new Promise(resolve => setTimeout(resolve, 0));
        try {
          if (file.size > 1048576) throw new Error("Large file");
          const text = await file.text();
          if (text.includes(String.fromCharCode(0)) || text.includes("�")) throw new Error("Not UTF-8 text");
          const result = checkText(text);
          for (const finding of result.findings) {
            showFinding(file.name, finding);
            results.findings.push({ file: file.name, ...finding });
          }
          results.capped += Number(result.truncated);
          results.checked++;
        } catch {
          results.skipped++;
        }
        progress.value = results.checked + results.skipped;
      }
      status.textContent = results.checked + " checked · " + results.skipped + " skipped · " + results.findings.length + " findings" +
        (results.capped ? " · " + results.capped + " reached the 50-findings limit" : "") + ".";
      if (results.checked) {
        report = results;
        if (exportReport) exportReport.disabled = false;
      }
    } finally {
      controls.forEach(control => control.disabled = false);
    }
  }

  scan.addEventListener("click", () => review(Array.from(files.files)));
  checkPaste?.addEventListener("click", () => {
    if (!source.value.trim()) {
      resetResults();
      status.textContent = "Paste some source or config text first.";
      return;
    }
    review([new File([source.value], "pasted-text")]);
  });
  clear?.addEventListener("click", () => {
    files.value = source.value = "";
    resetResults();
  });
  exportReport?.addEventListener("click", () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "project-security-findings.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
