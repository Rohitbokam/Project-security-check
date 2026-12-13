const byId = id => document.getElementById(id);
const source = byId("source");
const file = byId("file");
const scan = byId("scan");
const cancel = byId("cancel");
const report = byId("report");
const progress = byId("progress");
const status = byId("status");
const list = byId("findings");
let current, reportData;
let findings = [];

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
    report.disabled = false;
  }
  if (data.type === "error") throw new Error(data.message);
}

scan.addEventListener("click", async () => {
  current = new AbortController();
  scan.disabled = true;
  cancel.disabled = false;
  report.disabled = true;
  progress.value = 0;
  findings = [];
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
    scan.disabled = false;
    cancel.disabled = true;
  }
});

cancel.addEventListener("click", () => current?.abort());
report.addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(reportData, null, 2)], {type: "application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "python-security-report.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
