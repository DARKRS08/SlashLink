const API_BASE = (window.LINKSNAP_CONFIG?.API_BASE_URL || "").replace(/\/+$/, "");

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const type = response.headers.get("content-type") || "";
  const body = type.includes("application/json") ? await response.json() : null;
  if (!response.ok) {
    const error = new Error(body?.error || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  session: () => request("/api/auth/session"),
  login: (password) => request("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request("/api/auth/logout", { method: "POST", body: "{}" }),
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
