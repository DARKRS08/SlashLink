function apiOriginFromEnvironment() {
  const value = process.env.LINKSNAP_API_ORIGIN?.trim();
  if (!value) return null;

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("LINKSNAP_API_ORIGIN must be a valid HTTPS origin.");
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("LINKSNAP_API_ORIGIN must be an HTTPS origin without a path.");
  }

  return parsed.origin;
}

const rewrites = [];
const apiOrigin = apiOriginFromEnvironment();

if (apiOrigin) {
  rewrites.push(
    { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
    { source: "/health", destination: `${apiOrigin}/health` }
  );
}

rewrites.push(
  { source: "/admin", destination: "/admin/index.html" },
  { source: "/admin/", destination: "/admin/index.html" }
);

export const config = {
  trailingSlash: false,
  rewrites
};
