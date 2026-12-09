const { todayInTz, isValidDate, isFutureDate } = require('../../src/utils/dates');

describe('isValidDate', () => {
  test.each(['2026-10-15', '2028-02-29', '2026-01-01', '2026-12-31'])('accepts %s', (value) => {
    expect(isValidDate(value)).toBe(true);
  });

  test.each([
    ['impossible day', '2026-02-30'],
    ['Feb 29 in a non-leap year', '2026-02-29'],
    ['month 13', '2026-13-01'],
    ['day 0', '2026-10-00'],
    ['no zero padding', '2026-2-3'],
    ['wrong order', '15-10-2026'],
    ['a date with a time', '2026-10-15T10:00:00Z'],
    ['empty string', ''],
    ['a number', 20261015],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s', (_label, value) => {
    expect(isValidDate(value)).toBe(false);
  });
});

describe('todayInTz and isFutureDate', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test('returns a YYYY-MM-DD string', () => {
    expect(todayInTz('Asia/Kolkata')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('uses the given time zone: at 20:00 UTC it is already tomorrow in India', () => {
    jest.useFakeTimers({ now: new Date('2026-12-09T20:00:00Z') });

    expect(todayInTz('UTC')).toBe('2026-12-09');
    expect(todayInTz('Asia/Kolkata')).toBe('2026-12-10'); // UTC+5:30 -> 01:30 next day
    expect(todayInTz('America/Los_Angeles')).toBe('2026-12-09');
  });

  test('a patient in India logging after midnight is not blocked (the toISOString() bug)', () => {
    // 00:30 on 10 Dec in India is still 9 Dec in UTC.
    jest.useFakeTimers({ now: new Date('2026-12-09T19:00:00Z') });

    expect(isFutureDate('2026-12-10', 'Asia/Kolkata')).toBe(false);
    expect(isFutureDate('2026-12-10', 'UTC')).toBe(true); // what a naive UTC check would say
  });

  test('today is allowed, tomorrow is in the future', () => {
    jest.useFakeTimers({ now: new Date('2026-12-09T10:00:00Z') });

    expect(isFutureDate('2026-12-09', 'UTC')).toBe(false);
    expect(isFutureDate('2026-12-10', 'UTC')).toBe(true);
    expect(isFutureDate('2026-12-08', 'UTC')).toBe(false);
  });

  test('far-future and far-past dates', () => {
    expect(isFutureDate('2999-01-01')).toBe(true);
    expect(isFutureDate('2000-01-01')).toBe(false);
  });
});
