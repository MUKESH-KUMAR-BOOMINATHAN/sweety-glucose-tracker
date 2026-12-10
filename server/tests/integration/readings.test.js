const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { baseReading, addReading, fillDay, SLOTS } = require('../helpers/readings');
const { todayInTz } = require('../../src/utils/dates');

let asha; // logged-in agent for the main user
let ravi; // a second user, used for ownership checks

beforeEach(async () => {
  await resetDb();
  ({ agent: asha } = await registerAndLogin());
  ({ agent: ravi } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' }));
});
afterAll(closeDb);

const VALUE_RANGE = 'Value must be between 40 and 600 mg/dl.';
const VALUE_REQUIRED = 'Please enter a glucose value.';

describe('authentication is required', () => {
  test.each([
    ['GET', '/api/readings'],
    ['POST', '/api/readings'],
    ['PUT', '/api/readings/1'],
    ['DELETE', '/api/readings/1'],
  ])('%s %s returns 401 without a cookie', async (method, path) => {
    const res = await request(app)[method.toLowerCase()](path).send(baseReading);

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Please log in.');
  });
});

describe('POST /api/readings: success', () => {
  test('creates a reading and returns it', async () => {
    const res = await addReading(asha);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), date: '2026-10-15', slot: 'after_lunch', value: 145 });
  });

  test('stores the reading against the logged-in user', async () => {
    await addReading(asha);
    const { rows } = await pool.query(
      'SELECT u.email FROM readings r JOIN users u ON u.id = r.user_id',
    );

    expect(rows).toEqual([{ email: 'asha@test.com' }]);
  });

  test.each([40, 600])('accepts the boundary value %s', async (value) => {
    expect((await addReading(asha, { value })).status).toBe(201);
  });

  test('accepts a digit string for the value', async () => {
    const res = await addReading(asha, { value: '145' });

    expect(res.status).toBe(201);
    expect(res.body.value).toBe(145);
  });

  test("accepts today's date", async () => {
    expect((await addReading(asha, { date: todayInTz() })).status).toBe(201);
  });

  test('ignores a user_id sent in the body (cannot create readings for someone else)', async () => {
    await asha.post('/api/readings').send({ ...baseReading, user_id: 2 }).expect(201);
    const { rows } = await pool.query('SELECT user_id FROM readings');

    expect(rows).toEqual([{ user_id: 1 }]);
  });
});

describe('POST /api/readings: validation rules', () => {
  test.each([
    ['rule 1: value missing', { value: undefined }, VALUE_REQUIRED, 'value'],
    ['rule 1: value empty string', { value: '' }, VALUE_REQUIRED, 'value'],
    ['rule 1: value null', { value: null }, VALUE_REQUIRED, 'value'],
    ['rule 2: value 39', { value: 39 }, VALUE_RANGE, 'value'],
    ['rule 2: value 601', { value: 601 }, VALUE_RANGE, 'value'],
    ['rule 2: value 700', { value: 700 }, VALUE_RANGE, 'value'],
    ['rule 2: decimal value', { value: 145.5 }, VALUE_RANGE, 'value'],
    ['rule 2: text value', { value: 'abc' }, VALUE_RANGE, 'value'],
    ['rule 5: future date', { date: '2999-01-01' }, 'Date cannot be in the future.', 'date'],
    ['invalid date', { date: '2026-02-30' }, 'Please choose a valid date.', 'date'],
    ['missing date', { date: undefined }, 'Please choose a date.', 'date'],
    ['invalid slot', { slot: 'brunch' }, 'Please choose a time slot.', 'slot'],
  ])('%s -> 400 with the exact message', async (_label, overrides, message, field) => {
    const res = await addReading(asha, overrides);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ message, field });
  });

  test('a rejected reading is not saved', async () => {
    await addReading(asha, { value: 700 });
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM readings');

    expect(rows[0].n).toBe(0);
  });
});

describe('POST /api/readings: day rules', () => {
  test('rule 3: a second reading for the same slot and date is rejected', async () => {
    await addReading(asha).expect(201);
    const res = await addReading(asha, { value: 150 });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      message: 'You already have an After lunch reading for this date.',
      field: 'slot',
    });
  });

  test('the duplicate message names the slot and uses "a" for Morning (fasting)', async () => {
    await addReading(asha, { slot: 'morning_fasting' }).expect(201);
    const res = await addReading(asha, { slot: 'morning_fasting' });

    expect(res.body.error.message).toBe('You already have a Morning (fasting) reading for this date.');
  });

  test('the same slot on a different date is fine', async () => {
    await addReading(asha, { date: '2026-10-15' }).expect(201);
    expect((await addReading(asha, { date: '2026-10-14' })).status).toBe(201);
  });

  test('all four different slots can be saved on one day', async () => {
    await fillDay(asha);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM readings WHERE user_id = 1');

    expect(rows[0].n).toBe(4);
  });

  test('rule 4: a fifth reading on a full day is rejected with the "only 4" message', async () => {
    await fillDay(asha);
    const res = await addReading(asha, { slot: 'after_lunch' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You can add only 4 readings per day.');
  });

  test('a full day does not block other days', async () => {
    await fillDay(asha, '2026-10-15');
    expect((await addReading(asha, { date: '2026-10-14' })).status).toBe(201);
  });

  test('the rules are per user: two users can use the same date and slot', async () => {
    await addReading(asha).expect(201);
    expect((await addReading(ravi)).status).toBe(201);
  });

  test('if another request sneaks in after the check, the UNIQUE constraint still gives the friendly message', async () => {
    await addReading(asha).expect(201); // the "other request" that got in first

    // Make the pre-insert check see an empty day, as if it ran before that insert happened.
    const realQuery = pool.query.bind(pool);
    const spy = jest.spyOn(pool, 'query').mockImplementation((sql, ...rest) =>
      typeof sql === 'string' && sql.includes('SELECT slot FROM readings')
        ? Promise.resolve({ rows: [] })
        : realQuery(sql, ...rest),
    );

    try {
      const res = await addReading(asha, { value: 150 });

      expect(res.status).toBe(409); // not a 500
      expect(res.body.error.message).toBe('You already have an After lunch reading for this date.');
    } finally {
      spy.mockRestore();
    }
  });

  test('two simultaneous identical requests: exactly one wins, the other gets the duplicate error', async () => {
    const [a, b] = await Promise.all([addReading(asha), addReading(asha)]);
    const results = [a, b].sort((x, y) => x.status - y.status);

    expect(results.map((r) => r.status)).toEqual([201, 409]);
    expect(results[1].body.error.message).toBe('You already have an After lunch reading for this date.');
  });
});

describe('PUT /api/readings/:id', () => {
  let id;
  beforeEach(async () => {
    id = (await addReading(asha)).body.id;
  });

  const edit = (agent, readingId, overrides = {}) =>
    agent.put(`/api/readings/${readingId}`).send({ ...baseReading, ...overrides });

  test('changes the value (keeping its own slot does not clash with itself)', async () => {
    const res = await edit(asha, id, { value: 180 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id, date: '2026-10-15', slot: 'after_lunch', value: 180 });
  });

  test('can change the slot to a free one', async () => {
    const res = await edit(asha, id, { slot: 'after_dinner' });

    expect(res.status).toBe(200);
    expect(res.body.slot).toBe('after_dinner');
  });

  test('can move the reading to another date', async () => {
    const res = await edit(asha, id, { date: '2026-10-10' });

    expect(res.body.date).toBe('2026-10-10');
  });

  test('updates the updated_at timestamp', async () => {
    const before = (await pool.query('SELECT updated_at FROM readings WHERE id = $1', [id])).rows[0];
    await new Promise((resolve) => setTimeout(resolve, 20));
    await edit(asha, id, { value: 181 });
    const after = (await pool.query('SELECT updated_at FROM readings WHERE id = $1', [id])).rows[0];

    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });

  test('rejects moving onto a slot that is already taken that day', async () => {
    await addReading(asha, { slot: 'after_dinner' }).expect(201);
    const res = await edit(asha, id, { slot: 'after_dinner' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You already have an After dinner reading for this date.');
  });

  test('rejects moving into a day that already has 4 readings', async () => {
    await fillDay(asha, '2026-10-10');
    const res = await edit(asha, id, { date: '2026-10-10' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You can add only 4 readings per day.');
  });

  test('applies the same validation as create', async () => {
    const res = await edit(asha, id, { value: 9999 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe(VALUE_RANGE);
  });

  test('returns 404 for a reading that does not exist', async () => {
    expect((await edit(asha, 99999)).status).toBe(404);
  });

  test('returns 404 for a non-numeric id', async () => {
    expect((await edit(asha, 'abc')).status).toBe(404);
  });

  test("another user cannot edit it, and it is left unchanged", async () => {
    const res = await edit(ravi, id, { value: 500 });
    const { rows } = await pool.query('SELECT value_mgdl FROM readings WHERE id = $1', [id]);

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Reading not found.');
    expect(rows[0].value_mgdl).toBe(145);
  });
});

describe('DELETE /api/readings/:id', () => {
  let id;
  beforeEach(async () => {
    id = (await addReading(asha)).body.id;
  });

  test('deletes the reading', async () => {
    expect((await asha.delete(`/api/readings/${id}`)).status).toBe(204);
    const { rows } = await pool.query('SELECT 1 FROM readings WHERE id = $1', [id]);

    expect(rows).toHaveLength(0);
  });

  test('deleting frees the slot so it can be used again', async () => {
    await asha.delete(`/api/readings/${id}`).expect(204);

    expect((await addReading(asha)).status).toBe(201);
  });

  test('deleting twice returns 404 the second time', async () => {
    await asha.delete(`/api/readings/${id}`).expect(204);

    expect((await asha.delete(`/api/readings/${id}`)).status).toBe(404);
  });

  test("another user cannot delete it, and it still exists", async () => {
    const res = await ravi.delete(`/api/readings/${id}`);
    const { rows } = await pool.query('SELECT 1 FROM readings WHERE id = $1', [id]);

    expect(res.status).toBe(404);
    expect(rows).toHaveLength(1);
  });

  test('returns 404 for a non-numeric id', async () => {
    expect((await asha.delete('/api/readings/abc')).status).toBe(404);
  });
});

describe('GET /api/readings', () => {
  test('an empty list has total 0 and totalPages 0', async () => {
    const res = await asha.get('/api/readings');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [], page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  test('users only see their own readings', async () => {
    await addReading(asha).expect(201);
    await addReading(ravi, { value: 222 }).expect(201);

    const mine = await asha.get('/api/readings');
    const theirs = await ravi.get('/api/readings');

    expect(mine.body.data.map((r) => r.value)).toEqual([145]);
    expect(theirs.body.data.map((r) => r.value)).toEqual([222]);
  });

  test('newest day first, and morning to dinner within a day', async () => {
    await addReading(asha, { date: '2026-10-14', slot: 'after_lunch' });
    await addReading(asha, { date: '2026-10-15', slot: 'after_dinner' });
    await addReading(asha, { date: '2026-10-15', slot: 'morning_fasting' });
    await addReading(asha, { date: '2026-10-15', slot: 'after_lunch' });

    const res = await asha.get('/api/readings');

    expect(res.body.data.map((r) => `${r.date} ${r.slot}`)).toEqual([
      '2026-10-15 morning_fasting',
      '2026-10-15 after_lunch',
      '2026-10-15 after_dinner',
      '2026-10-14 after_lunch',
    ]);
  });

  describe('pagination', () => {
    beforeEach(async () => {
      // 5 readings: 2 days with 4 + 1 slots
      await fillDay(asha, '2026-10-15');
      await addReading(asha, { date: '2026-10-14' }).expect(201);
    });

    test('returns page metadata', async () => {
      const res = await asha.get('/api/readings?page=1&limit=2');

      expect(res.body).toMatchObject({ page: 1, limit: 2, total: 5, totalPages: 3 });
      expect(res.body.data).toHaveLength(2);
    });

    test('the last page holds the remainder', async () => {
      const res = await asha.get('/api/readings?page=3&limit=2');

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].date).toBe('2026-10-14');
    });

    test('pages do not overlap and together contain every reading', async () => {
      const ids = [];
      for (const page of [1, 2, 3]) {
        const res = await asha.get(`/api/readings?page=${page}&limit=2`);
        ids.push(...res.body.data.map((r) => r.id));
      }

      expect(new Set(ids).size).toBe(5);
    });

    test('a page past the end is empty, not an error', async () => {
      const res = await asha.get('/api/readings?page=99&limit=2');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    test.each([
      ['page=0', 'page must be a positive whole number.'],
      ['page=abc', 'page must be a positive whole number.'],
      ['limit=101', 'limit cannot be more than 100.'],
    ])('rejects %s', async (query, message) => {
      const res = await asha.get(`/api/readings?${query}`);

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe(message);
    });

    test('filters by a date range (inclusive)', async () => {
      const res = await asha.get('/api/readings?from=2026-10-15&to=2026-10-15');

      expect(res.body.total).toBe(4);
      expect(res.body.data.every((r) => r.date === '2026-10-15')).toBe(true);
    });
  });
});

describe('database constraints (the safety net behind the API rules)', () => {
  const insert = (value, slot = 'after_lunch') =>
    pool.query(
      "INSERT INTO readings (user_id, reading_date, slot, value_mgdl) VALUES (1, '2026-10-15', $1, $2)",
      [slot, value],
    );

  test('rejects a value outside 40-600 even if the API were bypassed', async () => {
    await expect(insert(700)).rejects.toMatchObject({ code: '23514' });
    await expect(insert(39)).rejects.toMatchObject({ code: '23514' });
  });

  test('rejects an unknown slot', async () => {
    await expect(insert(100, 'brunch')).rejects.toMatchObject({ code: '23514' });
  });

  test('rejects a duplicate slot on the same day', async () => {
    await insert(100);
    await expect(insert(110)).rejects.toMatchObject({ code: '23505' });
  });

  test('deleting a user deletes their readings', async () => {
    await addReading(asha).expect(201);
    await pool.query("DELETE FROM users WHERE email = 'asha@test.com'");
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM readings');

    expect(rows[0].n).toBe(0);
  });

  test('the slot list in the tests matches the database check constraint', async () => {
    for (const slot of SLOTS) {
      await expect(pool.query(
        "INSERT INTO readings (user_id, reading_date, slot, value_mgdl) VALUES (1, $1, $2, 100)",
        [`2026-09-0${SLOTS.indexOf(slot) + 1}`, slot],
      )).resolves.toBeDefined();
    }
  });
});

describe('GET /api/readings with an absurd page number', () => {
  beforeEach(resetDb);

  test('is a clear 400, not a server error', async () => {
    const { agent } = await registerAndLogin();
    const res = await agent.get('/api/readings?page=99999999999999999999').expect(400);
    expect(res.body.error.message).toBe('page is too large.');
    await agent.get('/api/readings?page=1000000').expect(200); // the largest allowed page just returns nothing
  });
});
