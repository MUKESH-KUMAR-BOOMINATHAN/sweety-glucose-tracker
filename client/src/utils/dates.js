// Dates travel through the whole app as plain 'YYYY-MM-DD' strings (the format of
// <input type="date"> and of the API). Strings in this format compare correctly as text.

// Today's date on THIS computer, as 'YYYY-MM-DD'. The 'en-CA' locale happens to use that format.
// (The server decides what "today" means for its own checks and has the final say.)
export function todayLocal() {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

// '2026-10-15' -> '15 Oct 2026'. Built from UTC parts so the time zone can never shift the day.
export function formatDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
