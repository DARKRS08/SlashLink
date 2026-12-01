function requireAdmin(req, res, next) {
  if (req.session && req.session.authenticated === true) {
    return next();
  }

  return res.status(401).json({ error: "Authentication required." });
}

function requireAllowedOrigin(origins) {
  const allowed = new Set(origins);

  return function checkOrigin(req, res, next) {
    const origin = req.get("origin");
    if (origin && allowed.has(origin)) {
      return next();
    }

    return res.status(403).json({ error: "Request origin is not allowed." });
  };
}

module.exports = { requireAdmin, requireAllowedOrigin };
