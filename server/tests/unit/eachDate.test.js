const { eachDate } = require('../../src/utils/dates');

describe('eachDate', () => {
  test('a single day returns just that day', () => {
    expect(eachDate('2026-10-15', '2026-10-15')).toEqual(['2026-10-15']);
  });

  test('includes both the first and the last day', () => {
    expect(eachDate('2026-10-29', '2026-11-02')).toEqual([
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
  });

  test('crosses a year boundary', () => {
    expect(eachDate('2025-12-30', '2026-01-02')).toEqual([
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
    ]);
  });

  test('includes 29 February in a leap year and skips it otherwise', () => {
    expect(eachDate('2024-02-28', '2024-03-01')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
    expect(eachDate('2026-02-28', '2026-03-01')).toEqual(['2026-02-28', '2026-03-01']);
  });

  test('a whole month has the right number of days', () => {
    expect(eachDate('2026-09-01', '2026-09-30')).toHaveLength(30);
    expect(eachDate('2026-10-01', '2026-10-31')).toHaveLength(31);
    expect(eachDate('2026-02-01', '2026-02-28')).toHaveLength(28);
  });

  test('returns an empty list when the start is after the end', () => {
    expect(eachDate('2026-10-16', '2026-10-15')).toEqual([]);
  });

  test('a full year has 365 or 366 days', () => {
    expect(eachDate('2026-01-01', '2026-12-31')).toHaveLength(365);
    expect(eachDate('2028-01-01', '2028-12-31')).toHaveLength(366);
  });
});
