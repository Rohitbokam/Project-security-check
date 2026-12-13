const {test} = require("node:test");
const assert = require("node:assert/strict");
const {reviewHeaders} = require("./headers.js");

test("checks a captured response without returning any header values", () => {
  const result = reviewHeaders("HTTP/2 200\r\nSet-Cookie: session=fixture\r\nX-Content-Type-Options: NoSniff", true);
  assert.equal(result.length, 3);
  assert(!JSON.stringify(result).includes("fixture"));
});

test("checks the final response after a redirect", () => {
  const raw = "HTTP/2 302\nContent-Security-Policy: default-src 'self'\n\nHTTP/2 200\nReferrer-Policy: no-referrer";
  assert(reviewHeaders(raw, false).some(item => item.header === "content-security-policy"));
});

test("requires HSTS only for HTTPS and treats zero max-age as disabled", () => {
  const raw = "Strict-Transport-Security: max-age=0";
  assert(reviewHeaders(raw, true).some(item => item.header === "strict-transport-security"));
  assert(!reviewHeaders(raw, false).some(item => item.header === "strict-transport-security"));
  assert(!reviewHeaders("Strict-Transport-Security: max-age=3600; includeSubDomains", true)
    .some(item => item.header === "strict-transport-security"));
});

test("rejects response bodies and empty input", () => {
  assert.throws(() => reviewHeaders(""));
  assert.throws(() => reviewHeaders("Server: example\n\n<html>"));
});
