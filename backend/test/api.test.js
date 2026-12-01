const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const session = require("express-session");
const { createApp } = require("../app");

function createMemoryModel() {
  let records = [];

  function matches(record, query) {
    if (query.shortCode && record.shortCode !== query.shortCode) return false;
    if (query.isActive !== undefined && record.isActive !== query.isActive) return false;
    if (query.$or) {
      return query.$or.some((condition) => {
        const [key, matcher] = Object.entries(condition)[0];
        return new RegExp(matcher.$regex, matcher.$options).test(record[key]);
      });
    }
    return true;
  }

  class MemoryLink {
    static async create(data) {
      if (records.some((record) => record.shortCode === data.shortCode)) {
        const error = new Error("Duplicate key");
        error.code = 11000;
        throw error;
      }
      const record = {
        ...data,
        clicks: 0,
        createdAt: new Date(),
        lastClickedAt: null,
        isActive: true
      };
      records.push(record);
      return { ...record };
    }

    static findOne(query) {
      const found = records.find((record) => matches(record, query));
      const value = found ? { ...found } : null;
      return {
        lean: async () => value,
        then(resolve, reject) {
          return Promise.resolve(value).then(resolve, reject);
        }
      };
    }

    static find(query) {
      const result = {
        sort(sortSpec) {
          const [[key, direction]] = Object.entries(sortSpec);
          records = records.sort((a, b) => {
            const comparison = key === "createdAt"
              ? new Date(a[key]) - new Date(b[key])
              : a[key] - b[key];
            return comparison * direction;
          });
          return result;
        },
        async lean() {
          return records.filter((record) => matches(record, query)).map((record) => ({ ...record }));
        }
      };
      return result;
    }

    static async countDocuments() {
      return records.length;
    }

    static async aggregate() {
      return [{ totalClicks: records.reduce((sum, record) => sum + record.clicks, 0) }];
    }

    static async findOneAndUpdate(query, update) {
      const record = records.find((item) => matches(item, query));
      if (!record) return null;
      record.clicks += update.$inc.clicks;
      record.lastClickedAt = update.$set.lastClickedAt;
      return { originalUrl: record.originalUrl };
    }

    static async findOneAndDelete(query) {
      const index = records.findIndex((record) => matches(record, query));
      if (index < 0) return null;
      return records.splice(index, 1)[0];
    }

    static reset() {
      records = [];
    }
  }

  return MemoryLink;
}

test("admin API supports authenticated creation, analytics, redirect, and deletion", async () => {
  const Link = createMemoryModel();
  const app = createApp({
    LinkModel: Link,
    sessionStore: new session.MemoryStore(),
    config: {
      adminPassword: "test-password-long-enough",
      allowedOrigins: ["http://frontend.test"],
      baseUrl: "https://go.example.test",
      nodeEnv: "test",
      sessionSecret: "test-session-secret-that-is-long-enough"
    }
  });
  const browser = request.agent(app);

  const unauthorized = await browser.get("/api/links");
  assert.equal(unauthorized.status, 401);

  const badLogin = await browser
    .post("/api/auth/login")
    .set("Origin", "http://frontend.test")
    .send({ password: "wrong-password" });
  assert.equal(badLogin.status, 401);

  const originlessLogin = await request(app)
    .post("/api/auth/login")
    .send({ password: "test-password-long-enough" });
  assert.equal(originlessLogin.status, 403);

  const login = await browser
    .post("/api/auth/login")
    .set("Origin", "http://frontend.test")
    .send({ password: "test-password-long-enough" });
  assert.equal(login.status, 200);
  assert.deepEqual(login.body, { authenticated: true });
  const sessionCookie = login.headers["set-cookie"].find((cookie) => cookie.startsWith("linksnap.sid="));
  assert.ok(sessionCookie, "successful login should issue an HTTP-only session cookie");
  assert.match(sessionCookie, /HttpOnly/i);
  assert.match(sessionCookie, /SameSite=Lax/i);
  const signedInCookie = sessionCookie.split(";")[0];

  const invalidUrl = await browser
    .post("/api/links")
    .set("Origin", "http://frontend.test")
    .send({ url: "javascript:alert(1)" });
  assert.equal(invalidUrl.status, 400);

  const created = await browser
    .post("/api/links")
    .set("Origin", "http://frontend.test")
    .send({ url: "https://example.com/a", customCode: "my-link" });
  assert.equal(created.status, 201);
  assert.equal(created.body.link.shortUrl, "https://go.example.test/my-link");

  const duplicate = await browser
    .post("/api/links")
    .set("Origin", "http://frontend.test")
    .send({ url: "https://example.org", customCode: "my-link" });
  assert.equal(duplicate.status, 409);

  const reservedAlias = await browser
    .post("/api/links")
    .set("Origin", "http://frontend.test")
    .send({ url: "https://example.org", customCode: "api" });
  assert.equal(reservedAlias.status, 400);

  const detail = await browser.get("/api/links/my-link");
  assert.equal(detail.status, 200);
  assert.equal(detail.body.link.originalUrl, "https://example.com/a");

  const search = await browser.get("/api/links?search=example.com");
  assert.equal(search.status, 200);
  assert.equal(search.body.links.length, 1);

  const stats = await browser.get("/api/stats");
  assert.deepEqual(stats.body, {
    totalLinks: 1,
    totalClicks: 0,
    averageClicksPerLink: 0
  });

  const redirect = await browser.get("/my-link");
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.location, "https://example.com/a");

  const updatedStats = await browser.get("/api/stats");
  assert.equal(updatedStats.body.totalClicks, 1);
  assert.equal(updatedStats.body.averageClicksPerLink, 1);

  const deletion = await browser
    .delete("/api/links/my-link")
    .set("Origin", "http://frontend.test");
  assert.equal(deletion.status, 200);
  assert.deepEqual(deletion.body, { deleted: true });

  const afterDelete = await browser.get("/api/stats");
  assert.equal(afterDelete.body.totalLinks, 0);

  const logout = await browser
    .post("/api/auth/logout")
    .set("Origin", "http://frontend.test");
  assert.equal(logout.status, 200);
  assert.equal((await browser.get("/api/links")).status, 401);
  const revokedSession = await request(app)
    .get("/api/links")
    .set("Cookie", signedInCookie);
  assert.equal(revokedSession.status, 401);
  assert.deepEqual((await browser.get("/api/auth/session")).body, { authenticated: false });
});

test("admin mutations reject an unapproved browser origin", async () => {
  const app = createApp({
    LinkModel: createMemoryModel(),
    sessionStore: new session.MemoryStore(),
    config: {
      adminPassword: "test-password-long-enough",
      allowedOrigins: ["http://frontend.test"],
      baseUrl: "https://go.example.test",
      nodeEnv: "test",
      sessionSecret: "test-session-secret-that-is-long-enough"
    }
  });
  const browser = request.agent(app);

  await browser.post("/api/auth/login").send({ password: "test-password-long-enough" });
  const result = await browser
    .post("/api/links")
    .set("Origin", "https://attacker.test")
    .send({ url: "https://example.com" });

  assert.equal(result.status, 403);
});

test("public shortening is rate-limited and does not expose admin link management", async () => {
  const app = createApp({
    LinkModel: createMemoryModel(),
    sessionStore: new session.MemoryStore(),
    config: {
      adminPassword: "test-password-long-enough",
      allowedOrigins: ["https://frontend.test"],
      baseUrl: "https://go.example.test",
      nodeEnv: "test",
      sessionSecret: "test-session-secret-that-is-long-enough"
    }
  });

  const invalid = await request(app)
    .post("/api/shorten")
    .set("Origin", "https://frontend.test")
    .send({ url: "javascript:alert(1)" });
  assert.equal(invalid.status, 400);

  const shortened = await request(app)
    .post("/api/shorten")
    .set("Origin", "https://frontend.test")
    .send({ url: "https://example.com/a" });
  assert.equal(shortened.status, 201);
  assert.equal(shortened.body.link.originalUrl, "https://example.com/a");
  assert.match(shortened.body.link.shortUrl, /^https:\/\/go\.example\.test\//);
  assert.equal((await request(app).get("/api/links")).status, 401);
});

test("production refuses to start with the temporary in-memory session store", () => {
  assert.throws(() => createApp({
    config: {
      adminPassword: "test-password-long-enough",
      allowedOrigins: ["https://frontend.test"],
      baseUrl: "https://go.example.test",
      nodeEnv: "production",
      sessionSecret: "test-session-secret-that-is-long-enough"
    }
  }), /persistent session store is required in production/i);
});

test("production session cookies require HTTPS and support the cross-origin dashboard", async () => {
  const app = createApp({
    sessionStore: new session.MemoryStore(),
    config: {
      adminPassword: "test-password-long-enough",
      allowedOrigins: ["https://frontend.test"],
      baseUrl: "https://go.example.test",
      nodeEnv: "production",
      sessionSecret: "test-session-secret-that-is-long-enough"
    }
  });

  const login = await request(app)
    .post("/api/auth/login")
    .set("Origin", "https://frontend.test")
    .set("X-Forwarded-Proto", "https")
    .send({ password: "test-password-long-enough" });
  assert.equal(login.status, 200);
  const cookie = login.headers["set-cookie"].find((value) => value.startsWith("linksnap.sid="));
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=None/i);
});
