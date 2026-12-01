// For Vercel, set LINKSNAP_API_ORIGIN in the project settings and leave this
// empty to use the same-origin /api proxy. For direct API access, put the
// public backend origin here (for example, https://api.example.com).
// This is a public address, never a secret.
const configuredApiBase = "";
const isLocalFrontend = ["localhost", "127.0.0.1"].includes(window.location.hostname);

window.LINKSNAP_CONFIG = {
  API_BASE_URL: configuredApiBase ||
    (isLocalFrontend && window.location.port === "5173" ? "http://localhost:5000" : "")
};
