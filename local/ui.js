const byId = id => document.getElementById(id);
const source = byId("source");
const file = byId("file");
const scan = byId("scan");
const cancel = byId("cancel");
const report = byId("report");
const csv = byId("csv");
const pdf = byId("pdf");
const counts = byId("counts");
const progress = byId("progress");
const status = byId("status");
const list = byId("findings");
let current, reportData;
let findings = [];

function showCounts() {
  const totals = {};
  for (const {severity} of findings) totals[severity] = (totals[severity] || 0) + 1;
  counts.replaceChildren();
  for (const severity of ["HIGH", "MEDIUM", "LOW", "ERROR"]) {
    const badge = document.createElement("span");
    badge.dataset.severity = severity;
    badge.textContent = severity + " " + (totals[severity] || 0);
    counts.append(badge);
  }
}

function enableReports(enabled) {
  for (const button of [report, csv, pdf]) button.disabled = !enabled;
}

showCounts();

file.addEventListener("change", async () => {
  const selected = file.files[0];
  if (!selected) return;
  if (selected.size > 131072) {
    status.textContent = "Choose a file up to 128 KiB.";
    return;
  }
  try {
    source.value = new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer());
    status.textContent = "File loaded. Choose Check source to analyze it.";
  } catch {
    status.textContent = "The file could not be read as UTF-8.";
  }
});

function showEvent(data) {
  if (data.type === "progress") {
    progress.value = data.completed;
    status.textContent = data.message;
  }
  if (data.type === "finding") {
    const finding = data.finding;
    findings.push(finding);
    showCounts();
    const item = document.createElement("li");
    item.textContent = [
      finding.severity, finding.title, finding.file + ":" + (finding.line ?? "?"),
      finding.rule, finding.remediation
    ].join(" · ");
    if (finding.documentation) {
      const link = document.createElement("a");
      link.href = finding.documentation;
      link.textContent = " Rule docs";
      item.append(link);
    }
    list.append(item);
  }
  if (data.type === "done") {
    if (data.scanner_status !== "completed") status.textContent = "Invalid syntax; Bandit was not run.";
    else status.textContent = data.count + " potential findings" +
      (data.truncated ? " (showing the first 250)." : ".");
    reportData = { summary: data, findings };
    enableReports(true);
  }
  if (data.type === "error") throw new Error(data.message);
}

scan.addEventListener("click", async () => {
  current = new AbortController();
  scan.disabled = true;
  cancel.disabled = false;
  enableReports(false);
  progress.classList.add("running");
  progress.value = 0;
  findings = [];
  showCounts();
  reportData = null;
  list.replaceChildren();
  status.textContent = "Submitting source to the local server…";
  try {
    const response = await fetch("/api/scan", {
      method: "POST", body: source.value, signal: current.signal,
      headers: { "Content-Type": "text/plain; charset=UTF-8" }
    });
    if (!response.ok) throw new Error((await response.json()).detail || "Scan could not start.");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      const frames = pending.split("\n\n");
      pending = frames.pop();
      for (const frame of frames) {
        if (frame.startsWith("data: ")) showEvent(JSON.parse(frame.slice(6)));
      }
    }
    if (!reportData) throw new Error("The scan ended before a report was available.");
  } catch (error) {
    status.textContent = error.name === "AbortError" ? "Scan canceled." : error.message;
  } finally {
    current = null;
    progress.classList.remove("running");
    scan.disabled = false;
    cancel.disabled = true;
  }
});

cancel.addEventListener("click", () => current?.abort());
function download(data, mime, extension) {
  const url = URL.createObjectURL(new Blob([data], {type: mime}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "python-security-report." + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

report.addEventListener("click", () => download(JSON.stringify(reportData, null, 2), "application/json", "json"));
csv.addEventListener("click", () => download(csvReport(reportData), "text/csv", "csv"));
pdf.addEventListener("click", () => download(pdfReport(reportData), "application/pdf", "pdf"));
