const router = require('express').Router();
const reportService = require('../services/reportService');
const { requireAuth } = require('../middleware/auth');
const { parseReportQuery } = require('../validation/reportSchemas');
const { todayInTz } = require('../utils/dates');

router.use(requireAuth);

// GET /api/reports?date=2026-10-15  (date defaults to today)
router.get('/', async (req, res) => {
  const { date } = parseReportQuery(req.query);
  res.json(await reportService.getReport(req.user.id, date || todayInTz()));
});

module.exports = router;
