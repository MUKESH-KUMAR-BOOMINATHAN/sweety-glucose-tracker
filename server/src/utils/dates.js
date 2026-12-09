const config = require('../config');

// Dates are plain 'YYYY-MM-DD' strings everywhere (API, database, tests).
// They compare correctly as strings: '2026-10-15' > '2026-09-30'.

// Today's calendar date in the app's time zone, e.g. '2026-12-09'.
// 'en-CA' formats dates as YYYY-MM-DD. We avoid toISOString() because it is always UTC,
// which is still "yesterday" in India for the first 5.5 hours of each day.
function todayInTz(timeZone = config.timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

// True only for a real calendar date in the exact format YYYY-MM-DD ('2026-02-30' is false).
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function isFutureDate(value, timeZone = config.timezone) {
  return value > todayInTz(timeZone);
}

module.exports = { todayInTz, isValidDate, isFutureDate };
