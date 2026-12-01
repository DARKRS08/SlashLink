const { Router } = require("express");
const { createHash, timingSafeEqual } = require("node:crypto");
const { requireAllowedOrigin } = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimit");

function passwordsMatch(candidate, expected) {
  const candidateDigest = createHash("sha256").update(candidate).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(candidateDigest, expectedDigest);
}

function createAuthRouter({ adminPassword, allowedOrigins }) {
  const router = Router();
  const checkOrigin = requireAllowedOrigin(allowedOrigins);

  router.get("/session", (req, res) => {
    res.json({ authenticated: req.session?.authenticated === true });
  });

  router.post("/login", checkOrigin, loginLimiter, (req, res, next) => {
    const password = req.body?.password;
    if (typeof password !== "string" || !passwordsMatch(password, adminPassword)) {
      return res.status(401).json({ error: "The password was not accepted." });
    }

    // Rotate the session ID after authentication to prevent session fixation.
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.authenticated = true;
      req.session.signedInAt = Date.now();
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.json({ authenticated: true });
      });
    });
  });

  router.post("/logout", checkOrigin, (req, res, next) => {
    const clearCookie = () => res.clearCookie("linksnap.sid", {
      httpOnly: true,
      secure: req.app.get("env") === "production",
      sameSite: req.app.get("env") === "production" ? "none" : "lax",
      path: "/"
    });

    if (!req.session) {
      clearCookie();
      return res.json({ authenticated: false });
    }

    req.session.destroy((error) => {
      if (error) return next(error);
      clearCookie();
      return res.json({ authenticated: false });
    });
  });

  return router;
}

module.exports = { createAuthRouter, passwordsMatch };
