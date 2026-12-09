const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { todayInTz } = require('../../src/utils/dates');

let asha; // user id 1
let ravi; // user id 2

// Insert readings straight into the database so we can use any past date.
async function seed(userId, rows) {
  for (const [date, slot, value] of rows) {
    await pool.query(
      'INSERT INTO readings (user_id, reading_date, slot, value_mgdl) VALUES ($1, $2, $3, $4)',
      [userId, date, slot, value],
    );
  }
}

const getReport = (agent, date) => agent.get(`/api/reports${date ? `?date=${date}` : ''}`);
const EMPTY = { count: 0, highest: null, lowest: null, average: null };

beforeEach(async () => {
  await resetDb();
  ({ agent: asha } = await registerAndLogin());
  ({ agent: ravi } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' }));
});
afterAll(closeDb);

// The data below is built around the boundaries of the 15 Oct 2026 example, so an
// off-by-one-day mistake in any range changes a number.
const seedBoundaryData = () =>
  seed(1, [
    ['2026-08-31', 'after_lunch', 300], // day before the previous month  -> excluded everywhere
    ['2026-09-01', 'morning_fasting', 100], // first day of previous month  -> included
    ['2026-09-15', 'after_lunch', 101],
    ['2026-09-30', 'after_dinner', 101], // last day of previous month   -> included
    ['2026-10-01', 'morning_fasting', 120], // first day of this month    -> month-to-date
    ['2026-10-15', 'morning_fasting', 90], // selected day
    ['2026-10-15', 'after_lunch', 140],
    ['2026-10-15', 'after_dinner', 200],
    ['2026-10-16', 'after_lunch', 500], // day AFTER the selected date    -> excluded everywhere
  ]);

describe('GET /api/reports: access', () => {
  test('requires login', async () => {
    const res = await request(app).get('/api/reports?date=2026-10-15');

    expect(res.status).toBe(401);
  });
});

describe('GET /api/reports: the 15 Oct 2026 example', () => {
  beforeEach(seedBoundaryData);

  test('returns the three ranges from the assignment', async () => {
    const res = await getReport(asha, '2026-10-15');

    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-10-15');
    expect(res.body.daily.range).toEqual({ from: '2026-10-15', to: '2026-10-15' });
    expect(res.body.monthToDate.range).toEqual({ from: '2026-10-01', to: '2026-10-15' });
    expect(res.body.previousMonth.range).toEqual({ from: '2026-09-01', to: '2026-09-30' });
  });

  test('daily: highest, lowest, average (1 decimal) and count for the selected day only', async () => {
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(daily.stats).toEqual({ count: 3, highest: 200, lowest: 90, average: 143.3 }); // 430 / 3
  });

  test('daily: lists each reading with its slot, in time-of-day order', async () => {
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(daily.readings.map((r) => [r.slot, r.value])).toEqual([
      ['morning_fasting', 90],
      ['after_lunch', 140],
      ['after_dinner', 200],
    ]);
    expect(daily.readings[0]).toEqual({
      id: expect.any(Number),
      date: '2026-10-15',
      slot: 'morning_fasting',
      value: 90,
    });
  });

  test('month-to-date: includes the 1st and the selected day, excludes the 16th', async () => {
    const { monthToDate } = (await getReport(asha, '2026-10-15')).body;

    // 120 + 90 + 140 + 200 = 550 over 4 readings
    expect(monthToDate.stats).toEqual({ count: 4, highest: 200, lowest: 90, average: 137.5 });
  });

  test('previous month: includes the 1st and the last day, excludes 31 Aug and 1 Oct', async () => {
    const { previousMonth } = (await getReport(asha, '2026-10-15')).body;

    // 100 + 101 + 101 = 302 over 3 readings -> 100.666... -> 100.7
    expect(previousMonth.stats).toEqual({ count: 3, highest: 101, lowest: 100, average: 100.7 });
  });

  test("other users' readings are never counted", async () => {
    await seed(2, [
      ['2026-10-15', 'after_lunch', 599],
      ['2026-10-10', 'after_lunch', 41],
      ['2026-09-10', 'after_lunch', 333],
    ]);
    const body = (await getReport(asha, '2026-10-15')).body;

    expect(body.daily.stats.count).toBe(3);
    expect(body.monthToDate.stats).toEqual({ count: 4, highest: 200, lowest: 90, average: 137.5 });
    expect(body.previousMonth.stats.count).toBe(3);

    // The list of readings must not leak another user's data either.
    expect(body.daily.readings.map((r) => r.value)).toEqual([90, 140, 200]);

    const raviBody = (await getReport(ravi, '2026-10-15')).body;
    expect(raviBody.daily.stats).toEqual({ count: 1, highest: 599, lowest: 599, average: 599 });
    expect(raviBody.daily.readings.map((r) => r.value)).toEqual([599]);
  });

  test('selecting an earlier date excludes later readings', async () => {
    const { monthToDate } = (await getReport(asha, '2026-10-01')).body;

    expect(monthToDate.stats).toEqual({ count: 1, highest: 120, lowest: 120, average: 120 });
  });
});

describe('GET /api/reports: empty states', () => {
  test('no readings at all: counts are 0 and the numbers are null, with an empty list', async () => {
    const { body } = await getReport(asha, '2026-10-15');

    expect(body.daily.stats).toEqual(EMPTY);
    expect(body.monthToDate.stats).toEqual(EMPTY);
    expect(body.previousMonth.stats).toEqual(EMPTY);
    expect(body.daily.readings).toEqual([]);
  });

  test('a day with no readings is empty while the month still has data', async () => {
    await seedBoundaryData();
    const { body } = await getReport(asha, '2026-10-20');

    expect(body.daily.stats).toEqual(EMPTY);
    expect(body.daily.readings).toEqual([]);
    expect(body.monthToDate.stats.count).toBe(5); // 1st, three on the 15th, and the 16th
    expect(body.previousMonth.stats.count).toBe(3);
  });

  test('a user with only other months of data sees an empty current month', async () => {
    await seed(1, [['2026-09-10', 'after_lunch', 150]]);
    const { body } = await getReport(asha, '2026-10-15');

    expect(body.monthToDate.stats).toEqual(EMPTY);
    expect(body.previousMonth.stats.count).toBe(1);
  });
});

describe('GET /api/reports: calculations', () => {
  test('one reading: highest, lowest and average are all that value', async () => {
    await seed(1, [['2026-10-15', 'after_lunch', 137]]);
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(daily.stats).toEqual({ count: 1, highest: 137, lowest: 137, average: 137 });
  });

  test.each([
    ['rounds down', [100, 100, 101], 100.3], // 100.333...
    ['rounds up', [100, 101, 101], 100.7], // 100.666...
    ['rounds a tie up', [100, 100, 100, 101], 100.3], // exactly 100.25
    ['needs no rounding', [100, 101], 100.5],
    ['whole number average', [100, 120], 110],
  ])('average %s', async (_label, values, expected) => {
    const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
    await seed(1, values.map((v, i) => ['2026-10-15', slots[i], v]));
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(daily.stats.average).toBe(expected);
  });

  test('the average is a number, not a string', async () => {
    await seed(1, [['2026-10-15', 'after_lunch', 101], ['2026-10-15', 'after_dinner', 100]]);
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(typeof daily.stats.average).toBe('number');
    expect(typeof daily.stats.count).toBe('number');
  });

  test('extreme allowed values (40 and 600)', async () => {
    await seed(1, [['2026-10-15', 'after_lunch', 40], ['2026-10-15', 'after_dinner', 600]]);
    const { daily } = (await getReport(asha, '2026-10-15')).body;

    expect(daily.stats).toEqual({ count: 2, highest: 600, lowest: 40, average: 320 });
  });
});

describe('GET /api/reports: month boundaries', () => {
  test('January: the previous month is December of the PREVIOUS year', async () => {
    await seed(1, [
      ['2025-11-30', 'after_lunch', 111], // excluded
      ['2025-12-01', 'after_lunch', 120], // included
      ['2025-12-31', 'after_lunch', 130], // included
      ['2026-01-01', 'after_lunch', 140], // this month
    ]);
    const { body } = await getReport(asha, '2026-01-10');

    expect(body.previousMonth.range).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(body.previousMonth.stats).toEqual({ count: 2, highest: 130, lowest: 120, average: 125 });
    expect(body.monthToDate.stats.count).toBe(1);
  });

  test('leap year: the previous month of March 2024 includes 29 February', async () => {
    // 2024 is used because report dates cannot be in the future.
    await seed(1, [
      ['2024-02-29', 'after_lunch', 150],
      ['2024-03-01', 'after_lunch', 160],
    ]);
    const { body } = await getReport(asha, '2024-03-05');

    expect(body.previousMonth.range).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(body.previousMonth.stats.count).toBe(1);
  });

  test('selecting the last day of a month', async () => {
    await seed(1, [['2026-10-31', 'after_lunch', 150], ['2026-09-30', 'after_lunch', 100]]);
    const { body } = await getReport(asha, '2026-10-31');

    expect(body.daily.stats.count).toBe(1);
    expect(body.monthToDate.stats.count).toBe(1);
    expect(body.previousMonth.stats.count).toBe(1);
  });
});

describe('GET /api/reports: the date parameter', () => {
  test('defaults to today when omitted', async () => {
    const { body } = await getReport(asha);

    expect(body.date).toBe(todayInTz());
    expect(body.daily.range).toEqual({ from: todayInTz(), to: todayInTz() });
  });

  test("today's date is allowed", async () => {
    expect((await getReport(asha, todayInTz())).status).toBe(200);
  });

  test.each([
    ['a future date', '2999-01-01', 'Date cannot be in the future.'],
    ['an impossible date', '2026-02-30', 'Please choose a valid date.'],
    ['the wrong format', '15-10-2026', 'Please choose a valid date.'],
    ['text', 'yesterday', 'Please choose a valid date.'],
  ])('rejects %s with 400', async (_label, date, message) => {
    const res = await getReport(asha, date);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ message, field: 'date' });
  });
});
