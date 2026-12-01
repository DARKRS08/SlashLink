const { Router } = require("express");
const { createLinkLimiter } = require("../middleware/rateLimit");
const createGeneratedLink = require("../utils/createGeneratedLink");
const { validateHttpUrl } = require("../utils/validate");
const { serializeLink } = require("./links");

function createShortenRouter({ Link, baseUrl }) {
  const router = Router();

  // Public visitors can create ordinary generated links. Admin-only link
  // management remains behind the existing /api/links authentication guard.
  router.post("/", createLinkLimiter, async (req, res, next) => {
    const urlResult = validateHttpUrl(req.body?.url);
    if (urlResult.error) {
      return res.status(400).json({ error: urlResult.error });
    }

    try {
      const created = await createGeneratedLink(Link, urlResult.value);
      return res.status(201).json({ link: serializeLink(created, baseUrl) });
    } catch (error) {
      if (error.code === "SHORT_CODE_GENERATION_FAILED") {
        return res.status(503).json({ error: error.message });
      }
      return next(error);
    }
  });

  return router;
}

module.exports = { createShortenRouter };
