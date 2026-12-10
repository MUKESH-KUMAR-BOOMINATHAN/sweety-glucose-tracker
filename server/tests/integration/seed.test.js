const request = require('supertest');
const app = require('../../src/app');
const { seed, DEMO_USER, DEMO_DOCTOR } = require('../../src/db/seed');
const { generateReadings } = require('../../src/db/seedData');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading } = require('../helpers/readings');

const TODAY = '2026-10-15'; // a fixed "today" so the expected numbers never change
const EXPECTED = generateReadings('2026-09-01', TODAY).length;

beforeEach(resetDb);
afterAll(closeDb);

const count = async (sql, params = []) => (await pool.query(sql, params)).rows[0].n;

describe('seed', () => {
  test('creates the demo user and the generated readings', async () => {
    const result = await seed({ today: TODAY });

    expect(result).toMatchObject({ readingCount: EXPECTED, from: '2026-09-01', to: TODAY });
    expect(await count("SELECT COUNT(*)::int AS n FROM users WHERE email = $1", [DEMO_USER.email])).toBe(1);
    expect(await count('SELECT COUNT(*)::int AS n FROM readings')).toBe(EXPECTED);
  });

  test('stores a bcrypt hash, not the demo password', async () => {
    await seed({ today: TODAY });
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [DEMO_USER.email]);

    expect(rows[0].password_hash).not.toBe(DEMO_USER.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$\d{2}\$/);
  });

  test('is safe to run repeatedly: no duplicate users (patient + doctor) or readings', async () => {
    await seed({ today: TODAY });
    await seed({ today: TODAY });
    await seed({ today: TODAY });

    expect(await count('SELECT COUNT(*)::int AS n FROM users')).toBe(2);
    expect(await count('SELECT COUNT(*)::int AS n FROM readings')).toBe(EXPECTED);
  });

  test('keeps the same user id when run again', async () => {
    const first = await seed({ today: TODAY });
    const second = await seed({ today: TODAY });

    expect(second.userId).toBe(first.userId);
  });

  test('puts readings only in the previous month and the current month up to today', async () => {
    await seed({ today: TODAY });
    const { rows } = await pool.query(
      'SELECT MIN(reading_date) AS first, MAX(reading_date) AS last FROM readings',
    );

    expect(rows[0].first >= '2026-09-01').toBe(true);
    expect(rows[0].last <= TODAY).toBe(true);
  });

  test("never touches another user's data", async () => {
    const { agent } = await registerAndLogin();
    await addReading(agent, { value: 222 }).expect(201);

    await seed({ today: TODAY });
    await seed({ today: TODAY });

    const { rows } = await pool.query(
      "SELECT value_mgdl FROM readings r JOIN users u ON u.id = r.user_id WHERE u.email = 'asha@test.com'",
    );
    expect(rows).toEqual([{ value_mgdl: 222 }]);
  });

  test('replaces edits made to the demo data, restoring the original', async () => {
    await seed({ today: TODAY });
    await pool.query('DELETE FROM readings WHERE user_id = (SELECT id FROM users WHERE email = $1)', [
      DEMO_USER.email,
    ]);

    await seed({ today: TODAY });

    expect(await count('SELECT COUNT(*)::int AS n FROM readings')).toBe(EXPECTED);
  });

  test('resets the demo password if it was changed', async () => {
    await seed({ today: TODAY });
    await pool.query("UPDATE users SET password_hash = 'tampered' WHERE email = $1", [DEMO_USER.email]);

    await seed({ today: TODAY });

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: DEMO_USER.email, password: DEMO_USER.password });
    expect(login.status).toBe(200);
  });

  test('refuses to run in production, and creates nothing', async () => {
    const config = require('../../src/config');
    const replaced = jest.replaceProperty(config, 'env', 'production');

    try {
      await expect(seed({ today: TODAY })).rejects.toThrow(/production/);
    } finally {
      replaced.restore();
    }
    expect(await count('SELECT COUNT(*)::int AS n FROM users')).toBe(0);
    expect(await count('SELECT COUNT(*)::int AS n FROM readings')).toBe(0);
  });

  test('in production it only runs when ALLOW_DEMO_SEED is explicitly true (the Docker demo)', async () => {
    const config = require('../../src/config');
    const env = jest.replaceProperty(config, 'env', 'production');
    const allow = jest.replaceProperty(config, 'allowDemoSeed', true);

    try {
      await expect(seed({ today: TODAY })).resolves.toBeDefined();
    } finally {
      allow.restore();
      env.restore();
    }
    expect(await count('SELECT COUNT(*)::int AS n FROM users')).toBe(2);
  });

  test('if saving the readings fails halfway, everything is rolled back and nothing is left open', async () => {
    const realConnect = pool.connect.bind(pool);
    const spy = jest.spyOn(pool, 'connect').mockImplementation(async () => {
      const client = await realConnect();
      // A proxy wraps the connection WITHOUT changing the real one, which goes back into the
      // pool afterwards and must stay clean for later tests.
      return new Proxy(client, {
        get(target, prop) {
          if (prop === 'query') {
            // Let the user be created, then fail when the readings are inserted.
            return (sql, ...rest) =>
              typeof sql === 'string' && sql.includes('INSERT INTO readings')
                ? Promise.reject(new Error('disk full'))
                : target.query(sql, ...rest);
          }
          const value = target[prop];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });

    try {
      await expect(seed({ today: TODAY })).rejects.toThrow('disk full');
    } finally {
      spy.mockRestore();
    }

    // The user created before the failure must have been undone...
    expect(await count('SELECT COUNT(*)::int AS n FROM users')).toBe(0);
    // ...and the connection must not be left stuck inside an open transaction.
    expect(
      await count(
        `SELECT COUNT(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND state LIKE 'idle in transaction%'`,
      ),
    ).toBe(0);
    // ...so seeding again works normally.
    await expect(seed({ today: TODAY })).resolves.toBeDefined();
  });

  test('all seeded readings obey the database rules (value 40-600, one per slot per day)', async () => {
    // The INSERT would fail on a bad row, so reaching here proves they are valid.
    await expect(seed({ today: TODAY })).resolves.toBeDefined();
  });
});

describe('seed: the demo user can use the app', () => {
  let demo;
  beforeEach(async () => {
    await seed({ today: TODAY });
    demo = request.agent(app);
    await demo.post('/api/auth/login').send({ email: DEMO_USER.email, password: DEMO_USER.password }).expect(200);
  });

  test('can log in and sees their own readings, newest first', async () => {
    const res = await demo.get('/api/readings?limit=5');

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(EXPECTED);
    expect(res.body.data[0].date <= TODAY).toBe(true);
    expect(res.body.data[0].date >= res.body.data[4].date).toBe(true);
  });

  test('all three reports have data (daily for a full day, month-to-date and previous month)', async () => {
    const { body } = await demo.get('/api/reports?date=2026-10-14');

    expect(body.daily.stats.count).toBeGreaterThan(0);
    expect(body.monthToDate.stats.count).toBeGreaterThan(0);
    expect(body.previousMonth.range).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(body.previousMonth.stats.count).toBeGreaterThan(20);
    expect(body.previousMonth.stats.average).toBeGreaterThan(90);
    expect(body.previousMonth.stats.average).toBeLessThan(200);
  });

  test('can add a reading on a day that has a free slot', async () => {
    // 2026-10-15 is seeded; find any day with fewer than 4 readings and use a missing slot.
    const { rows } = await pool.query(
      `SELECT reading_date, COUNT(*)::int AS n FROM readings GROUP BY reading_date HAVING COUNT(*) < 4 LIMIT 1`,
    );
    expect(rows.length).toBe(1);
    const date = rows[0].reading_date;
    const used = (await pool.query('SELECT slot FROM readings WHERE reading_date = $1', [date])).rows.map(
      (r) => r.slot,
    );
    const free = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'].find(
      (s) => !used.includes(s),
    );

    const res = await addReading(demo, { date, slot: free, value: 110 });

    expect(res.status).toBe(201);
  });
});

describe('seed: demo doctor', () => {
  test('creates a doctor assigned to the demo patient, and repeating adds no duplicate link', async () => {
    await seed({ today: TODAY });
    await seed({ today: TODAY });

    const { rows } = await pool.query(
      `SELECT d.role, d.email AS doctor_email, p.email AS patient_email
       FROM doctor_patients dp JOIN users d ON d.id = dp.doctor_id JOIN users p ON p.id = dp.patient_id`,
    );
    expect(rows).toEqual([{ role: 'doctor', doctor_email: DEMO_DOCTOR.email, patient_email: DEMO_USER.email }]);
  });
});
