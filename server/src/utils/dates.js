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

const pad = (n) => String(n).padStart(2, '0');

// Format a UTC-based Date as 'YYYY-MM-DD'. UTC getters keep the server's own time zone
// from shifting the result.
const formatUtc = (date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

// The three report ranges for a selected date (all inclusive):
//   daily          the selected date itself
//   monthToDate    the 1st of that month up to the selected date
//   previousMonth  the whole calendar month before the selected date's month
function getReportRanges(selectedDate) {
  const [year, month] = selectedDate.split('-').map(Number); // month is 1-12

  // Date.UTC months are 0-based, so `month - 1` is this month and `month - 2` the previous one.
  // Out-of-range months roll over by themselves: month index -1 becomes December of last year.
  const previousStart = new Date(Date.UTC(year, month - 2, 1));
  // Day 0 of a month means "the day before the 1st", i.e. the last day of the previous month.
  // This handles 28/29/30/31-day months and leap years without a lookup table.
  const previousEnd = new Date(Date.UTC(year, month - 1, 0));

  return {
    daily: { from: selectedDate, to: selectedDate },
    monthToDate: { from: `${year}-${pad(month)}-01`, to: selectedDate },
    previousMonth: { from: formatUtc(previousStart), to: formatUtc(previousEnd) },
  };
}

// Every date from `from` to `to`, inclusive, as 'YYYY-MM-DD' strings.
// Adding whole days in UTC avoids daylight-saving surprises.
function eachDate(from, to) {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const dates = [];
  for (let day = 0; ; day += 1) {
    const current = formatUtc(new Date(Date.UTC(fromYear, fromMonth - 1, fromDay + day)));
    if (current > to) break;
    dates.push(current);
  }
  return dates;
}

module.exports = { todayInTz, isValidDate, isFutureDate, getReportRanges, eachDate };

// Whole years between a birth date and `today` (both 'YYYY-MM-DD'). The birthday counts on the
// day itself: born 2000-03-10, on 2026-03-09 the age is 25, on 2026-03-10 it is 26.
function ageOn(birthDate, today = todayInTz()) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return ty - by - (hadBirthday ? 0 : 1);
}

module.exports.ageOn = ageOn;
