const headerRules = [
  ["content-security-policy", "No enforced Content Security Policy", "Set a site-specific policy and test it before enforcing."],
  ["x-content-type-options", "Missing or invalid nosniff directive", "Set X-Content-Type-Options: nosniff.", value => value.toLowerCase() === "nosniff"],
  ["referrer-policy", "No explicit Referrer-Policy", "Set an explicit policy appropriate for this site."],
  ["strict-transport-security", "HSTS not enabled", "For HTTPS deployments, review HSTS before setting a nonzero max-age.",
    value => /(?:^|;)\s*max-age\s*=\s*[1-9]\d*(?:\s*;|\s*$)/i.test(value)]
];

function reviewHeaders(input, https) {
  const headers = new Map();
  for (const line of input.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^HTTP\/\S+\s+\d{3}(?:\s|$)/i.test(line)) {
      headers.clear();
      continue;
    }
    const match = /^([\w!#$%&'*+.^\x60|~-]+):\s*(.*)$/.exec(line);
    if (!match) throw new Error("Paste response header lines only, without the response body.");
    const name = match[1].toLowerCase();
    const value = match[2].trim();
    headers.set(name, headers.has(name) ? headers.get(name) + ", " + value : value);
  }
  if (!headers.size) throw new Error("Paste at least one response header.");
  return headerRules
    .filter(([name]) => https || name !== "strict-transport-security")
    .filter(([name, , , valid = Boolean]) => !valid(headers.get(name) || ""))
    .map(([header, title, remediation]) => ({header, title, remediation}));
}

if (typeof module !== "undefined") module.exports = {reviewHeaders};

if (typeof document !== "undefined") {
  document.getElementById("check-headers").addEventListener("click", () => {
    const input = document.getElementById("headers").value;
    const output = document.getElementById("header-results");
    const summary = document.getElementById("header-status");
    output.replaceChildren();
    try {
      if (input.length > 16384) throw new Error("Use at most 16,384 characters.");
      const findings = reviewHeaders(input, document.getElementById("https-response").checked);
      summary.textContent = findings.length + " configuration observations.";
      for (const finding of findings) {
        const item = document.createElement("li");
        item.textContent = finding.title + ". " + finding.remediation;
        output.append(item);
      }
    } catch (error) {
      summary.textContent = error.message;
    }
  });
}
