const { getReportRanges } = require('../../src/utils/dates');

describe('getReportRanges', () => {
  test('matches the assignment example: 15 Oct 2026', () => {
    expect(getReportRanges('2026-10-15')).toEqual({
      daily: { from: '2026-10-15', to: '2026-10-15' },
      monthToDate: { from: '2026-10-01', to: '2026-10-15' },
      previousMonth: { from: '2026-09-01', to: '2026-09-30' },
    });
  });

  test.each([
    ['January rolls back to December of the previous year', '2026-01-10', '2025-12-01', '2025-12-31'],
    ['March after a leap February', '2028-03-05', '2028-02-01', '2028-02-29'],
    ['March after a normal February', '2026-03-05', '2026-02-01', '2026-02-28'],
    ['a century year that is not a leap year (2100)', '2100-03-01', '2100-02-01', '2100-02-28'],
    ['a 400-year leap year (2000)', '2000-03-01', '2000-02-01', '2000-02-29'],
    ['December looks back at November (30 days)', '2026-12-31', '2026-11-01', '2026-11-30'],
    ['May looks back at April (30 days)', '2026-05-31', '2026-04-01', '2026-04-30'],
    ['August looks back at July (31 days)', '2026-08-15', '2026-07-01', '2026-07-31'],
    ['the first of a month', '2026-10-01', '2026-09-01', '2026-09-30'],
    ['the last day of a 31-day month', '2026-10-31', '2026-09-01', '2026-09-30'],
  ])('previous month: %s', (_label, selected, from, to) => {
    expect(getReportRanges(selected).previousMonth).toEqual({ from, to });
  });

  test('month-to-date starts on the 1st and ends on the selected date', () => {
    expect(getReportRanges('2026-02-28').monthToDate).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(getReportRanges('2026-10-01').monthToDate).toEqual({ from: '2026-10-01', to: '2026-10-01' });
  });

  test('daily is exactly the selected date', () => {
    expect(getReportRanges('2026-07-04').daily).toEqual({ from: '2026-07-04', to: '2026-07-04' });
  });

  // Property check: for EVERY day from 2024 to 2028, the previous month must end the day
  // before this month starts, start on a 1st, and lie entirely before the selected date.
  test('every day 2024-2028: ranges are contiguous and well-formed', () => {
    const day = 24 * 60 * 60 * 1000;
    const toMs = (s) => Date.parse(`${s}T00:00:00Z`);

    for (let t = Date.UTC(2024, 0, 1); t <= Date.UTC(2028, 11, 31); t += day) {
      const selected = new Date(t).toISOString().slice(0, 10);
      const { monthToDate, previousMonth } = getReportRanges(selected);

      expect(toMs(previousMonth.to) + day).toBe(toMs(monthToDate.from)); // no gap, no overlap
      expect(previousMonth.from.endsWith('-01')).toBe(true);
      expect(previousMonth.from <= previousMonth.to).toBe(true);
      expect(previousMonth.to < selected).toBe(true);
      expect(monthToDate.from <= selected).toBe(true);
    }
  });
});
