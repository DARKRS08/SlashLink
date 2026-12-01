const path = require("node:path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const session = require("express-session");
const Link = require("./models/Link");
const { apiLimiter } = require("./middleware/rateLimit");
const { createAuthRouter } = require("./routes/auth");
const { createLinksRouter } = require("./routes/links");
const { createShortenRouter } = require("./routes/shorten");
const { createStatsRouter } = require("./routes/stats");
const { createRedirectRouter } = require("./routes/redirect");

function normalizeOrigins(frontendUrl) {
  return (frontendUrl || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      let parsed;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error("FRONTEND_URL must contain valid origin URLs.");
      }
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password ||
          parsed.pathname !== "/" || parsed.search || parsed.hash) {
        throw new Error("FRONTEND_URL must contain valid origin URLs.");
      }
      return parsed.origin;
    });
}

function createApp(options = {}) {
  const config = options.config || {};
  const LinkModel = options.LinkModel || Link;
  const allowedOrigins = normalizeOrigins(
    (config.allowedOrigins || normalizeOrigins(config.frontendUrl)).join(",")
  );
  if (!allowedOrigins.length) {
    throw new Error("FRONTEND_URL must contain at least one allowed origin.");
  }
  const baseUrlValue = config.baseUrl || "http://localhost:5000";
  const parsedBaseUrl = new URL(baseUrlValue);
  if (!["http:", "https:"].includes(parsedBaseUrl.protocol) || parsedBaseUrl.username ||
      parsedBaseUrl.password || parsedBaseUrl.pathname !== "/" || parsedBaseUrl.search || parsedBaseUrl.hash) {
    throw new Error("BASE_URL must be an HTTP(S) origin without a path.");
  }
  const baseUrl = parsedBaseUrl.origin;
  const sessionSecret = config.sessionSecret || process.env.SESSION_SECRET;
  const adminPassword = config.adminPassword || process.env.ADMIN_PASSWORD;
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  if (!adminPassword || adminPassword.length < 12) {
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  }
  const production = config.nodeEnv === "production";
  const sessionStore = options.sessionStore || new session.MemoryStore();
  if (production && !options.sessionStore) {
    throw new Error("A persistent session store is required in production.");
  }

  const app = express();
  app.set("env", config.nodeEnv || process.env.NODE_ENV || "development");
  app.disable("x-powered-by");
  if (production) {
    // Render terminates HTTPS at its proxy and forwards the original protocol.
    app.set("trust proxy", 1);
  }
  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  }));
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin is not allowed."));
    },
    credentials: true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type"]
  }));
  app.use(express.json({ limit: "10kb" }));
  app.use(session({
    name: "linksnap.sid",
    secret: sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 8 * 60 * 60 * 1000,
      httpOnly: true,
      secure: production,
      sameSite: production ? "none" : "lax",
      path: "/"
    }
  }));

  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api", apiLimiter);
  app.use("/api/auth", createAuthRouter({
    adminPassword,
    allowedOrigins
  }));
  app.use("/api/shorten", createShortenRouter({ Link: LinkModel, baseUrl }));
  app.use("/api/links", createLinksRouter({ Link: LinkModel, baseUrl, allowedOrigins }));
  app.use("/api/stats", createStatsRouter({ Link: LinkModel }));
  app.use("/", createRedirectRouter({ Link: LinkModel }));

  app.use((req, res) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "API endpoint not found." });
    }
    return res.status(404).sendFile("404.html", {
      root: path.join(__dirname, "../frontend")
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON." });
    }
    if (error.message === "Origin is not allowed.") {
      return res.status(403).json({ error: "Request origin is not allowed." });
    }
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ error: "The request contains invalid data." });
    }
    if (error.name === "MongoServerSelectionError" || error.name === "MongooseServerSelectionError") {
      return res.status(503).json({ error: "The database is temporarily unavailable." });
    }

    console.error("Request failed:", error.message);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}

module.exports = { createApp, normalizeOrigins };
