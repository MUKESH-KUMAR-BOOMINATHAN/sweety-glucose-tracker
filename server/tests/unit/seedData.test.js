const { generateReadings } = require('../../src/db/seedData');
const { SLOTS } = require('../../src/constants/slots');

const FROM = '2026-09-01';
const TO = '2026-10-15';
const readings = generateReadings(FROM, TO);

// How many readings does each calendar day have?
function countsPerDay(list, from, to) {
  const { eachDate } = require('../../src/utils/dates');
  const counts = Object.fromEntries(eachDate(from, to).map((date) => [date, 0]));
  list.forEach((r) => {
    counts[r.date] += 1;
  });
  return Object.values(counts);
}

const average = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('generateReadings: every reading is valid', () => {
  test('produces some readings', () => {
    expect(readings.length).toBeGreaterThan(50);
  });

  test('every slot is one of the four valid slots', () => {
    expect(readings.every((r) => SLOTS.includes(r.slot))).toBe(true);
  });

  test('every value is a whole number inside the allowed 40-600 range', () => {
    expect(readings.every((r) => Number.isInteger(r.value) && r.value >= 40 && r.value <= 600)).toBe(true);
  });

  test('every date is inside the requested range', () => {
    expect(readings.every((r) => r.date >= FROM && r.date <= TO)).toBe(true);
  });

  test('never has two readings for the same slot on the same day', () => {
    const keys = new Set(readings.map((r) => `${r.date}|${r.slot}`));
    expect(keys.size).toBe(readings.length);
  });

  test('never has more than 4 readings on one day', () => {
    expect(Math.max(...countsPerDay(readings, FROM, TO))).toBeLessThanOrEqual(4);
  });
});

describe('generateReadings: realistic demo data', () => {
  const perDay = countsPerDay(readings, FROM, TO);

  test('most days are complete (4 readings)', () => {
    const complete = perDay.filter((n) => n === 4).length;
    expect(complete).toBeGreaterThan(perDay.length / 2);
  });

  test('some days are incomplete, so the demo shows partial days', () => {
    expect(perDay.some((n) => n > 0 && n < 4)).toBe(true);
  });

  test('at least one day has no readings, so the demo shows an empty day', () => {
    expect(perDay.some((n) => n === 0)).toBe(true);
  });

  test('fasting readings are lower on average than readings after meals', () => {
    const fasting = average(readings.filter((r) => r.slot === 'morning_fasting').map((r) => r.value));
    const afterMeals = average(readings.filter((r) => r.slot !== 'morning_fasting').map((r) => r.value));

    expect(fasting).toBeLessThan(afterMeals);
  });

  test('covers both the previous month and the current month', () => {
    expect(readings.some((r) => r.date.startsWith('2026-09'))).toBe(true);
    expect(readings.some((r) => r.date.startsWith('2026-10'))).toBe(true);
  });
});

describe('generateReadings: repeatable', () => {
  test('the same inputs always give exactly the same readings', () => {
    expect(generateReadings(FROM, TO)).toEqual(readings);
  });

  test('a different seed gives different readings', () => {
    expect(generateReadings(FROM, TO, 7)).not.toEqual(readings);
  });

  test("a day's readings do not change when the range is extended", () => {
    // Extending the range at the END must not alter the earlier days.
    const longer = generateReadings(FROM, '2026-10-31');
    expect(longer.filter((r) => r.date <= TO)).toEqual(readings);
  });

  test('a date gives the same readings whatever range it is generated in', () => {
    // So re-seeding next month keeps every day that is still in range exactly as it was.
    const later = generateReadings('2026-10-01', TO);

    expect(later).toEqual(readings.filter((r) => r.date >= '2026-10-01'));
  });

  test('stays the same over time: a known week always produces these exact readings', () => {
    // A "golden" check. If it fails, the demo data changed. That is fine if you meant to
    // change the generator; update these numbers then. It stops accidental changes.
    // The week was chosen because it includes partial days (a skipped slot).
    const week = generateReadings('2026-11-01', '2026-11-07').map((r) => [r.date, r.slot, r.value]);

    expect(week).toEqual([
      ['2026-11-01', 'morning_fasting', 110],
      ['2026-11-01', 'after_breakfast', 141],
      ['2026-11-01', 'after_dinner', 130], // after_lunch was skipped
      ['2026-11-02', 'morning_fasting', 101],
      ['2026-11-02', 'after_breakfast', 143],
      ['2026-11-02', 'after_lunch', 140],
      ['2026-11-02', 'after_dinner', 159],
      ['2026-11-03', 'morning_fasting', 109],
      ['2026-11-03', 'after_breakfast', 146],
      ['2026-11-03', 'after_lunch', 170],
      ['2026-11-03', 'after_dinner', 157],
      ['2026-11-04', 'morning_fasting', 109],
      ['2026-11-04', 'after_breakfast', 135],
      ['2026-11-04', 'after_lunch', 131],
      ['2026-11-04', 'after_dinner', 175],
      ['2026-11-05', 'morning_fasting', 115],
      ['2026-11-05', 'after_breakfast', 126],
      ['2026-11-05', 'after_lunch', 136],
      ['2026-11-05', 'after_dinner', 145],
      ['2026-11-06', 'morning_fasting', 145],
      ['2026-11-06', 'after_breakfast', 203],
      ['2026-11-06', 'after_lunch', 173], // after_dinner was skipped
      ['2026-11-07', 'morning_fasting', 118],
      ['2026-11-07', 'after_breakfast', 143],
      ['2026-11-07', 'after_lunch', 133], // after_dinner was skipped
    ]);
  });

  test('an empty range gives no readings', () => {
    expect(generateReadings('2026-10-16', '2026-10-15')).toEqual([]);
  });
});
