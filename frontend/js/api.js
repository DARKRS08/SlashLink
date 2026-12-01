const API_BASE = (window.LINKSNAP_CONFIG?.API_BASE_URL || "").replace(/\/+$/, "");

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });
  } catch {
    const error = new Error("The LinkSnap API could not be reached.");
    error.code = "API_UNAVAILABLE";
    throw error;
  }

  const type = response.headers.get("content-type") || "";
  const body = type.includes("application/json")
    ? await response.json().catch(() => null)
    : null;
  if (!response.ok) {
    const message = body?.error || (
      response.status === 404
        ? "The LinkSnap API route was not found."
        : response.status >= 500
          ? "The LinkSnap service is temporarily unavailable."
          : "Something went wrong. Please try again."
    );
    const error = new Error(message);
    error.status = response.status;
    if (response.status === 404 || response.status === 502 || response.status === 504) {
      error.code = "API_UNAVAILABLE";
    }
    throw error;
  }
  return body;
}

export const api = {
  health: () => request("/health"),
  session: () => request("/api/auth/session"),
  login: (password) => request("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request("/api/auth/logout", { method: "POST", body: "{}" }),
  shorten: (url) => request("/api/shorten", { method: "POST", body: JSON.stringify({ url }) }),
  links: (sort = "newest", search = "") => {
    const params = new URLSearchParams({ sort });
    if (search) params.set("search", search);
    return request(`/api/links?${params}`);
  },
  createLink: (url, customCode) => request("/api/links", {
    method: "POST",
    body: JSON.stringify({ url, ...(customCode ? { customCode } : {}) })
  }),
  deleteLink: (code) => request(`/api/links/${encodeURIComponent(code)}`, { method: "DELETE" }),
  stats: () => request("/api/stats"),
  baseUrl: API_BASE
};

export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();
  if (!copied) throw new Error("Clipboard access is unavailable.");
}
