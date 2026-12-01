const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const frontendRoot = path.resolve(__dirname, "..");

function readFrontendFile(relativePath) {
  return fs.readFileSync(path.join(frontendRoot, relativePath), "utf8");
}

test("the root document is a public homepage, not the admin login", () => {
  const home = readFrontendFile("index.html");

  assert.match(home, /<title>LinkSnap — Your links\. Shorter\. Smarter\.<\/title>/);
  assert.match(home, /id="hero-title">Your links\.<br><span>Shorter\. Smarter\.<\/span>/);
  assert.match(home, /id="public-shorten-form"/);
  assert.match(home, /id="features"/);
  assert.match(home, /id="how-it-works"/);
  assert.match(home, /<footer class="public-footer">/);
  assert.doesNotMatch(home, /id="login-screen"/);
});

test("the admin route keeps the existing authenticated dashboard", () => {
  const admin = readFrontendFile("admin/index.html");

  assert.match(admin, /id="login-screen"/);
  assert.match(admin, /id="login-form"/);
  assert.match(admin, /id="app-shell"/);
  assert.match(admin, /id="links-table-body"/);
  assert.match(admin, /id="delete-dialog"/);
  assert.match(admin, /src="\/js\/app\.js"/);
});

test("invalid frontend routes have a custom Vercel 404 document", () => {
  const notFound = readFrontendFile("404.html");
  assert.match(notFound, /Page not found — LinkSnap/);
  assert.match(notFound, /class="not-found-code">404<\/span>/);
  assert.match(notFound, /href="\/">Back to LinkSnap/);
});

test("Vercel routes admin explicitly and only proxies the API when configured", async () => {
  const configUrl = pathToFileURL(path.join(frontendRoot, "vercel.mjs")).href;
  const previousOrigin = process.env.LINKSNAP_API_ORIGIN;

  try {
    delete process.env.LINKSNAP_API_ORIGIN;
    const withoutApi = await import(`${configUrl}?test=${Date.now()}-empty`);
    assert.equal(withoutApi.config.trailingSlash, false);
    assert.deepEqual(withoutApi.config.rewrites, [
      { source: "/admin", destination: "/admin/index.html" },
      { source: "/admin/", destination: "/admin/index.html" }
    ]);

    process.env.LINKSNAP_API_ORIGIN = "https://api.example.test/";
    const withApi = await import(`${configUrl}?test=${Date.now()}-configured`);
    assert.deepEqual(withApi.config.rewrites, [
      { source: "/api/:path*", destination: "https://api.example.test/api/:path*" },
      { source: "/health", destination: "https://api.example.test/health" },
      { source: "/admin", destination: "/admin/index.html" },
      { source: "/admin/", destination: "/admin/index.html" }
    ]);

    process.env.LINKSNAP_API_ORIGIN = "http://api.example.test";
    await assert.rejects(
      import(`${configUrl}?test=${Date.now()}-invalid`),
      /LINKSNAP_API_ORIGIN must be a valid HTTPS origin|must be an HTTPS origin/
    );
  } finally {
    if (previousOrigin === undefined) delete process.env.LINKSNAP_API_ORIGIN;
    else process.env.LINKSNAP_API_ORIGIN = previousOrigin;
  }
});

test("API configuration uses localhost only for the local development host", () => {
  const config = readFrontendFile("config.js");
  assert.match(config, /const configuredApiBase = ""/);
  assert.match(config, /isLocalFrontend && window\.location\.port === "5173"/);
  assert.doesNotMatch(config, /API_BASE_URL:\s*"http:\/\/localhost/);
});

test("API client reports a missing backend clearly and uses configurable base URLs", async () => {
  const previousWindow = global.window;
  const previousFetch = global.fetch;
  const apiModuleUrl = pathToFileURL(path.join(frontendRoot, "js", "api.js")).href;

  try {
    const requestedUrls = [];
    global.window = { LINKSNAP_CONFIG: { API_BASE_URL: "https://api.example.test" } };
    global.fetch = async (url) => {
      requestedUrls.push(url);
      return {
        ok: false,
        status: 404,
        headers: { get: () => "text/html" }
      };
    };

    const { api } = await import(`${apiModuleUrl}?test=${Date.now()}`);
    await assert.rejects(api.health(), (error) => {
      assert.equal(error.code, "API_UNAVAILABLE");
      assert.equal(error.status, 404);
      return true;
    });
    assert.deepEqual(requestedUrls, ["https://api.example.test/health"]);
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousFetch === undefined) delete global.fetch;
    else global.fetch = previousFetch;
  }
});

test("API client converts network failures into a clear unavailable-backend error", async () => {
  const previousWindow = global.window;
  const previousFetch = global.fetch;
  const apiModuleUrl = pathToFileURL(path.join(frontendRoot, "js", "api.js")).href;

  try {
    global.window = { LINKSNAP_CONFIG: { API_BASE_URL: "" } };
    global.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const { api } = await import(`${apiModuleUrl}?test=${Date.now()}-network`);
    await assert.rejects(api.shorten("https://example.test"), (error) => {
      assert.equal(error.code, "API_UNAVAILABLE");
      assert.match(error.message, /could not be reached/i);
      return true;
    });
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousFetch === undefined) delete global.fetch;
    else global.fetch = previousFetch;
  }
});
