require("dotenv").config();

const mongoose = require("mongoose");
const { MongoStore } = require("connect-mongo");
const { createApp, normalizeOrigins } = require("./app");
const connectDatabase = require("./config/db");

async function start() {
  const required = ["MONGODB_URI", "ADMIN_PASSWORD", "SESSION_SECRET", "FRONTEND_URL", "BASE_URL"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}. See backend/.env.example.`);
  }
  if (process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  if (process.env.ADMIN_PASSWORD.length < 12) {
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  }
  const isProduction = process.env.NODE_ENV === "production";
  const frontendOrigins = normalizeOrigins(process.env.FRONTEND_URL);
  if (!frontendOrigins.length) {
    throw new Error("FRONTEND_URL must contain at least one allowed frontend origin.");
  }
  const baseUrl = new URL(process.env.BASE_URL);
  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password ||
      baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    throw new Error("BASE_URL must be an HTTP(S) origin without a path.");
  }
  if (isProduction && (baseUrl.protocol !== "https:" || frontendOrigins.some((origin) => new URL(origin).protocol !== "https:"))) {
    throw new Error("Production FRONTEND_URL and BASE_URL values must use HTTPS.");
  }

  await connectDatabase(process.env.MONGODB_URI);

  const sessionStore = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: "linksnap_sessions",
    ttl: 8 * 60 * 60
  });

  const app = createApp({
    sessionStore,
    config: {
      adminPassword: process.env.ADMIN_PASSWORD,
      allowedOrigins: frontendOrigins,
      baseUrl: baseUrl.origin,
      nodeEnv: process.env.NODE_ENV || "development",
      sessionSecret: process.env.SESSION_SECRET
    }
  });

  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => console.log(`LinkSnap API listening on port ${port}.`));
}

start().catch((error) => {
  console.error(`LinkSnap could not start: ${error.message}`);
  process.exitCode = 1;
});
