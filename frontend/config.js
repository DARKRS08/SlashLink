// Vercel can proxy /api to the Render service using frontend/vercel.json;
// leave API_BASE_URL empty for that same-origin setup. For direct API access,
// set the backend's public origin here. This value is public, never a secret.
window.LINKSNAP_CONFIG = {
  API_BASE_URL: window.location.hostname === "localhost" && window.location.port === "5173"
    ? "http://localhost:5000"
    : ""
};
