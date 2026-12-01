const RESERVED_CODES = new Set([
  "api",
  "admin",
  "dashboard",
  "analytics",
  "settings",
  "login",
  "logout",
  "links",
  "stats",
  "health",
  "favicon.ico",
  "robots.txt",
  "404"
]);

function validateHttpUrl(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return { error: "Enter a URL to shorten." };
  }

  const input = value.trim();
  if (input.length > 2048) {
    return { error: "That URL is too long. Use a URL under 2,048 characters." };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    return { error: "Enter a complete URL, including https:// or http://." };
  }

  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    return { error: "Only HTTP and HTTPS URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { error: "URLs containing embedded usernames or passwords are not allowed." };
  }

  return { value: parsed.toString() };
}

function validateCustomCode(value) {
  if (value === undefined || value === null) {
    return { value: null };
  }

  if (typeof value !== "string") {
    return { error: "Custom codes must be text." };
  }

  const code = value.trim();
  if (!code) {
    return { value: null };
  }

  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(code)) {
    return { error: "Use 3–32 letters, numbers, hyphens, or underscores for a custom code." };
  }

  const normalized = code.toLowerCase();
  if (RESERVED_CODES.has(normalized)) {
    return { error: "That custom code is reserved. Please choose another." };
  }

  return { value: normalized };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  RESERVED_CODES,
  escapeRegExp,
  validateCustomCode,
  validateHttpUrl
};
