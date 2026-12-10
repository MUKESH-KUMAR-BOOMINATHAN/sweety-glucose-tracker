// Dates travel through the whole app as plain 'YYYY-MM-DD' strings (the format of
// <input type="date"> and of the API). Strings in this format compare correctly as text.

// Fixed month names. We do NOT use toLocaleDateString for these: some browsers and Node versions
// spell September "Sept" and others "Sep", so the same date would look different on different
// machines. A fixed list gives the same text everywhere (and matches the assignment's examples).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Today's date on THIS computer, as 'YYYY-MM-DD'. The 'en-CA' locale happens to use that format.
// (The server decides what "today" means for its own checks and has the final say.)
export function todayLocal() {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

// '2026-10-31' + 1 -> '2026-11-01'. Done in UTC so daylight-saving changes can never shift the day.
export function addDays(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return moved.toISOString().slice(0, 10);
}

// '2026-10-01' -> '1 Oct' (no year), for the start of a range.
export function formatDayMonth(dateString) {
  const [, month, day] = dateString.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

// '2026-10-15' -> '15 Oct 2026'.
export function formatDate(dateString) {
  const [year] = dateString.split('-');
  return `${formatDayMonth(dateString)} ${year}`;
}

// A report range as text:
//   same day        -> '15 Oct 2026'
//   same year       -> '1 Oct – 15 Oct 2026'
//   different years -> '1 Dec 2025 – 10 Jan 2026' (rare: only across a year boundary)
export function formatRange(from, to) {
  if (from === to) return formatDate(to);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? formatDayMonth(from) : formatDate(from)} – ${formatDate(to)}`;
}

// Whole years between a birth date and today (both 'YYYY-MM-DD'); the birthday counts on the day itself.
export function ageOn(birthDate, today = todayLocal()) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm > bm || (tm === bm && td >= bd) ? 0 : 1);
}
