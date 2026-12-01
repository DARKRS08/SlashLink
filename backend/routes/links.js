const { Router } = require("express");
const { requireAdmin, requireAllowedOrigin } = require("../middleware/auth");
const { createLinkLimiter } = require("../middleware/rateLimit");
const generateCode = require("../utils/generateCode");
const { escapeRegExp, validateCustomCode, validateHttpUrl } = require("../utils/validate");

function serializeLink(link, baseUrl) {
  return {
    originalUrl: link.originalUrl,
    shortCode: link.shortCode,
    shortUrl: `${baseUrl}/${encodeURIComponent(link.shortCode)}`,
    clicks: link.clicks,
    createdAt: link.createdAt,
    lastClickedAt: link.lastClickedAt || null,
    isActive: link.isActive
  };
}

function isDuplicateKey(error) {
  return error && error.code === 11000;
}

function createLinksRouter({ Link, baseUrl, allowedOrigins }) {
  const router = Router();
  const checkOrigin = requireAllowedOrigin(allowedOrigins);
  router.use(requireAdmin);

  router.post("/", checkOrigin, createLinkLimiter, async (req, res, next) => {
    const urlResult = validateHttpUrl(req.body?.url);
    if (urlResult.error) {
      return res.status(400).json({ error: urlResult.error });
    }

    const codeResult = validateCustomCode(req.body?.customCode);
    if (codeResult.error) {
      return res.status(400).json({ error: codeResult.error });
    }

    const customCode = codeResult.value;
    if (customCode) {
      try {
        const existing = await Link.findOne({ shortCode: customCode });
        if (existing) {
          return res.status(409).json({ error: "That custom code is already in use." });
        }

        const created = await Link.create({
          originalUrl: urlResult.value,
          shortCode: customCode
        });
        return res.status(201).json({ link: serializeLink(created, baseUrl) });
      } catch (error) {
        if (isDuplicateKey(error)) {
          return res.status(409).json({ error: "That custom code is already in use." });
        }
        return next(error);
      }
    }

    // A unique database index is authoritative; retry the extremely unlikely
    // collision rather than returning a link that could belong to someone else.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await Link.create({
          originalUrl: urlResult.value,
          shortCode: generateCode()
        });
        return res.status(201).json({ link: serializeLink(created, baseUrl) });
      } catch (error) {
        if (!isDuplicateKey(error)) {
          return next(error);
        }
      }
    }

    return res.status(503).json({ error: "A short code could not be generated. Please try again." });
  });

  router.get("/", async (req, res, next) => {
    try {
      const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 200) : "";
      const filter = search
        ? {
            $or: [
              { shortCode: { $regex: escapeRegExp(search), $options: "i" } },
              { originalUrl: { $regex: escapeRegExp(search), $options: "i" } }
            ]
          }
        : {};
      const sort = req.query.sort === "clicks" ? { clicks: -1, createdAt: -1 } : { createdAt: -1 };
      const links = await Link.find(filter).sort(sort).lean();
      return res.json({ links: links.map((link) => serializeLink(link, baseUrl)) });
    } catch (error) {
      return next(error);
    }
  });

  router.get("/:code", async (req, res, next) => {
    try {
      const link = await Link.findOne({ shortCode: req.params.code }).lean();
      if (!link) {
        return res.status(404).json({ error: "Link not found." });
      }
      return res.json({ link: serializeLink(link, baseUrl) });
    } catch (error) {
      return next(error);
    }
  });

  router.delete("/:code", checkOrigin, async (req, res, next) => {
    try {
      const deleted = await Link.findOneAndDelete({ shortCode: req.params.code });
      if (!deleted) {
        return res.status(404).json({ error: "Link not found." });
      }
      return res.json({ deleted: true });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createLinksRouter, serializeLink };
