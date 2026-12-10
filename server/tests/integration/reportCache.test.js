const cache = require('../../src/cache/cache');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading } = require('../helpers/readings');

// A stand-in for Redis that keeps everything in a Map and counts reads, so the tests need no
// real Redis and can see whether a request was served from the cache.
function fakeRedis() {
  const store = new Map();
  return {
    store,
    gets: 0,
    async get(key) {
      this.gets += 1;
      return store.get(key) ?? null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    },
    async scan(cursor, _match, pattern) {
      const prefix = pattern.replace('*', '');
      return ['0', [...store.keys()].filter((key) => key.startsWith(prefix))];
    },
    async del(...keys) {
      keys.forEach((key) => store.delete(key));
    },
  };
}

const DATE = '2026-10-15';
const report = (agent) => agent.get(`/api/reports?date=${DATE}`).expect(200);

let redis;
beforeEach(async () => {
  await resetDb();
  redis = fakeRedis();
  cache.setClientForTests(redis);
});
afterEach(() => cache.setClientForTests(null));
afterAll(closeDb);

describe('report cache', () => {
  test('the second request is answered from the cache, with the same result', async () => {
    const { agent } = await registerAndLogin();
    await addReading(agent, { value: 150 }).expect(201);

    const first = await report(agent);
    expect(redis.store.size).toBe(1);

    // Change the data behind the API's back: only a cached answer can still say 150.
    await pool.query('UPDATE readings SET value_mgdl = 200');
    const second = await report(agent);

    expect(second.body).toEqual(first.body);
    expect(second.body.daily.stats.highest).toBe(150);
  });

  test('adding, editing and deleting a reading each clear the cache', async () => {
    const { agent } = await registerAndLogin();
    const created = await addReading(agent, { value: 150 }).expect(201);
    expect((await report(agent)).body.daily.stats.highest).toBe(150);

    await agent.put(`/api/readings/${created.body.id}`).send({ date: DATE, slot: 'after_lunch', value: 180 }).expect(200);
    expect((await report(agent)).body.daily.stats.highest).toBe(180);

    await addReading(agent, { slot: 'morning_fasting', value: 220 }).expect(201);
    expect((await report(agent)).body.daily.stats.count).toBe(2);

    await agent.delete(`/api/readings/${created.body.id}`).expect(204);
    const after = (await report(agent)).body;
    expect(after.daily.stats).toMatchObject({ count: 1, highest: 220 });
  });

  test('every cached date of the user is cleared, not just one', async () => {
    const { agent } = await registerAndLogin();
    await addReading(agent, { value: 150 }).expect(201);
    await agent.get('/api/reports?date=2026-10-15').expect(200);
    await agent.get('/api/reports?date=2026-10-16').expect(200);
    expect(redis.store.size).toBe(2);

    await addReading(agent, { date: '2026-10-01', slot: 'morning_fasting', value: 100 }).expect(201);
    expect(redis.store.size).toBe(0);
  });

  test("one user's change does not clear another user's cache", async () => {
    const { agent: asha } = await registerAndLogin();
    const { agent: ravi } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' });
    await report(asha);
    await report(ravi);
    expect(redis.store.size).toBe(2);

    await addReading(ravi, { value: 150 }).expect(201);
    expect(redis.store.size).toBe(1);
  });

  test('users never get each other\'s cached report', async () => {
    const { agent: asha } = await registerAndLogin();
    const { agent: ravi } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' });
    await addReading(asha, { value: 150 }).expect(201);

    expect((await report(asha)).body.daily.stats.count).toBe(1);
    expect((await report(ravi)).body.daily.stats.count).toBe(0);
  });

  test('a Redis that fails never breaks reports or writes', async () => {
    const down = async () => {
      throw new Error('connection refused');
    };
    cache.setClientForTests({ get: down, set: down, scan: down, del: down });

    const { agent } = await registerAndLogin();
    await addReading(agent, { value: 150 }).expect(201);
    expect((await report(agent)).body.daily.stats.highest).toBe(150);
    await agent.get('/api/readings').expect(200);
  });
});

describe('without Redis configured', () => {
  test('reports still work (the cache is simply off)', async () => {
    cache.setClientForTests(null); // tests never configure REDIS_URL
    const { agent } = await registerAndLogin();
    await addReading(agent, { value: 150 }).expect(201);
    expect((await report(agent)).body.daily.stats.highest).toBe(150);
  });
});
