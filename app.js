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
  const files = document.querySelector("#files");
  const scan = document.querySelector("#scan");
  const demo = document.querySelector("#demo");
  const progress = document.querySelector("#progress");
  const status = document.querySelector("#status");
  const list = document.querySelector("#findings");

  function showFinding(name, finding) {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    heading.textContent = finding.title;
    item.append(heading, name + ":" + finding.line + " — " + finding.fix);
    list.append(item);
  }

  async function review(selection) {
    if (!selection.length || selection.length > 50) {
      status.textContent = "Choose between 1 and 50 files.";
      return;
    }

    scan.disabled = demo.disabled = files.disabled = true;
    try {
      list.replaceChildren();
      progress.max = selection.length;
      progress.value = 0;
      let checked = 0, skipped = 0, found = 0, capped = 0;

      for (const file of selection) {
        status.textContent = "Checking file " + (checked + skipped + 1) + " of " + selection.length + "…";
        await new Promise(resolve => setTimeout(resolve, 0));
        try {
          if (file.size > 1048576) throw new Error("Large file");
          const text = await file.text();
          if (text.includes("\0") || text.includes("\uFFFD")) throw new Error("Not UTF-8 text");
          const result = checkText(text);
          for (const finding of result.findings) showFinding(file.name, finding);
          found += result.findings.length;
          capped += Number(result.truncated);
          checked++;
        } catch {
          skipped++;
        }
        progress.value = checked + skipped;
      }

      status.textContent = checked + " checked · " + skipped + " skipped · " + found + " findings" +
        (capped ? " · " + capped + " files reached the 50-findings limit" : "") + ".";
    } finally {
      scan.disabled = demo.disabled = files.disabled = false;
    }
  }

  scan.addEventListener("click", () => review(Array.from(files.files)));
  demo.addEventListener("click", () => review([
    new File(['APP_DEBUG=true\nAPI_KEY="demo-value-not-a-real-key"\n'], "sample.env"),
    new File(['CORS_ORIGIN="*"\n'], "sample.conf")
  ]));
}
