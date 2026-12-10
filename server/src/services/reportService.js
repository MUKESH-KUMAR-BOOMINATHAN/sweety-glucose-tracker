const { pool } = require('../db/pool');
const { getReportRanges } = require('../utils/dates');
const cache = require('../cache/cache');
const { toReading, SLOT_ORDER_SQL } = require('./readingService');

// Highest, lowest, average (1 decimal) and count for one user over an inclusive date range.
// With no readings, COUNT is 0 and the others are NULL, which we pass on as null so the
// client can show an empty state.
async function statsFor(userId, { from, to }) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)                  AS count,
            MAX(value_mgdl)           AS highest,
            MIN(value_mgdl)           AS lowest,
            ROUND(AVG(value_mgdl), 1) AS average
     FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [userId, from, to],
  );
  const row = rows[0];

  return {
    count: Number(row.count), // COUNT comes back as a string
    highest: row.highest,
    lowest: row.lowest,
    average: row.average === null ? null : Number(row.average), // numeric also comes back as a string
  };
}

async function readingsFor(userId, { from, to }) {
  const { rows } = await pool.query(
    `SELECT id, reading_date, slot, value_mgdl FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date, ${SLOT_ORDER_SQL}`,
    [userId, from, to],
  );
  return rows.map(toReading);
}

async function getReport(userId, selectedDate) {
  const cached = await cache.getReport(userId, selectedDate);
  if (cached) return cached;

  const report = await buildReport(userId, selectedDate);
  await cache.setReport(userId, selectedDate, report);
  return report;
}

async function buildReport(userId, selectedDate) {
  const ranges = getReportRanges(selectedDate);

  // The four queries are independent, so run them at the same time.
  const [dailyStats, monthToDateStats, previousMonthStats, dailyReadings] = await Promise.all([
    statsFor(userId, ranges.daily),
    statsFor(userId, ranges.monthToDate),
    statsFor(userId, ranges.previousMonth),
    readingsFor(userId, ranges.daily),
  ]);

  return {
    date: selectedDate,
    daily: { range: ranges.daily, stats: dailyStats, readings: dailyReadings },
    monthToDate: { range: ranges.monthToDate, stats: monthToDateStats },
    previousMonth: { range: ranges.previousMonth, stats: previousMonthStats },
  };
}

module.exports = { getReport };
