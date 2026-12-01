const { Router } = require("express");
const { requireAdmin } = require("../middleware/auth");

function createStatsRouter({ Link }) {
  const router = Router();
  router.use(requireAdmin);

  router.get("/", async (req, res, next) => {
    try {
      const [totalLinks, clickAggregate] = await Promise.all([
        Link.countDocuments({}),
        Link.aggregate([{ $group: { _id: null, totalClicks: { $sum: "$clicks" } } }])
      ]);
      const totalClicks = clickAggregate[0]?.totalClicks || 0;

      return res.json({
        totalLinks,
        totalClicks,
        averageClicksPerLink: totalLinks ? Number((totalClicks / totalLinks).toFixed(1)) : 0
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createStatsRouter };
