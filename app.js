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
