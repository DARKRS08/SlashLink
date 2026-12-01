const { Router } = require("express");
const path = require("node:path");
const { RESERVED_CODES } = require("../utils/validate");

function createRedirectRouter({ Link }) {
  const router = Router();

  router.get("/:code", async (req, res, next) => {
    if (RESERVED_CODES.has(req.params.code.toLowerCase())) {
      return next();
    }

    try {
      // The atomic update records the click before the redirect is issued.
      // No visitor IP, user agent, or fingerprint is written to analytics.
      const link = await Link.findOneAndUpdate(
        { shortCode: req.params.code, isActive: true },
        { $inc: { clicks: 1 }, $set: { lastClickedAt: new Date() } },
        { new: true, projection: { originalUrl: 1 } }
      );

      if (!link) {
        return res.status(404).sendFile("404.html", { root: path.join(__dirname, "../../frontend") });
      }

      return res.redirect(302, link.originalUrl);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createRedirectRouter };
