const test = require("node:test");
const assert = require("node:assert/strict");
const generateCode = require("../utils/generateCode");
const { escapeRegExp, validateCustomCode, validateHttpUrl } = require("../utils/validate");

test("URL validation accepts HTTP(S) and canonicalizes the destination", () => {
  assert.equal(validateHttpUrl(" https://example.com/path ").value, "https://example.com/path");
  assert.equal(validateHttpUrl("http://example.com").value, "http://example.com/");
});

test("URL validation rejects unsafe schemes, credentials, and malformed values", () => {
  assert.match(validateHttpUrl("javascript:alert(1)").error, /Only HTTP and HTTPS/);
  assert.match(validateHttpUrl("https://user:pass@example.com").error, /usernames or passwords/);
  assert.ok(validateHttpUrl("not a URL").error);
  assert.ok(validateHttpUrl(" ").error);
});

test("custom codes are normalized and reserved or unsafe codes are rejected", () => {
  assert.equal(validateCustomCode("My-Link_2").value, "my-link_2");
  assert.equal(validateCustomCode("").value, null);
  assert.ok(validateCustomCode("api").error);
  assert.ok(validateCustomCode("bad alias").error);
  assert.ok(validateCustomCode("ab").error);
});

test("generated codes are URL-safe and search terms are escaped", () => {
  assert.match(generateCode(), /^[a-f0-9]{10}$/);
  assert.equal(escapeRegExp("a.b[1]"), "a\\.b\\[1\\]");
});
