const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading, fillDay } = require('../helpers/readings');
const { findUsersToRemind, runReminderJob, connectionOptions, startReminders } = require('../../src/jobs/reminders');

const DATE = '2026-10-15';

beforeEach(resetDb);
afterAll(closeDb);

describe('daily reminder job', () => {
  test('reminds users with fewer than 4 readings, with their count, and skips users with 4', async () => {
    const { agent: none } = await registerAndLogin({ name: 'Asha', email: 'asha@test.com' });
    const { agent: some } = await registerAndLogin({ name: 'Bala', email: 'bala@test.com' });
    const { agent: full } = await registerAndLogin({ name: 'Chitra', email: 'chitra@test.com' });
    await addReading(some, { slot: 'morning_fasting' }).expect(201);
    await addReading(some, { slot: 'after_lunch' }).expect(201);
    await fillDay(full);

    const users = await findUsersToRemind(DATE);

    expect(users.map((u) => [u.name, u.readingCount])).toEqual([
      ['Asha', 0],
      ['Bala', 2],
    ]);
    expect(none).toBeDefined();
  });

  test('only readings of the given day count', async () => {
    const { agent } = await registerAndLogin();
    await fillDay(agent, '2026-10-14'); // a full day, but yesterday

    expect(await findUsersToRemind(DATE)).toHaveLength(1);
    expect(await findUsersToRemind('2026-10-14')).toHaveLength(0);
  });

  test('doctors are never reminded', async () => {
    await registerAndLogin({ name: 'Dr Who', email: 'doc@test.com' });
    await pool.query("UPDATE users SET role = 'doctor' WHERE email = 'doc@test.com'");

    expect(await findUsersToRemind(DATE)).toEqual([]);
  });

  test('logs one line per user plus a summary, and never exposes anything but name, email and count', async () => {
    const { agent } = await registerAndLogin({ name: 'Bala', email: 'bala@test.com' });
    await addReading(agent, { slot: 'after_lunch' }).expect(201);
    const lines = [];

    await runReminderJob({ date: DATE, log: (line) => lines.push(line) });

    expect(lines).toEqual([
      '[reminder] 2026-10-15: Bala <bala@test.com> has 1/4 readings today.',
      '[reminder] 2026-10-15: 1 user(s) reminded.',
    ]);
  });

  test('with nobody to remind it only logs the summary', async () => {
    const lines = [];
    await runReminderJob({ date: DATE, log: (line) => lines.push(line) });
    expect(lines).toEqual(['[reminder] 2026-10-15: 0 user(s) reminded.']);
  });

  test('is not started when Redis is not configured', async () => {
    expect(await startReminders()).toBeNull(); // tests never configure REDIS_URL
  });

  test('turns a Redis URL into BullMQ connection options', () => {
    expect(connectionOptions('redis://localhost:6379')).toMatchObject({ host: 'localhost', port: 6379, maxRetriesPerRequest: null });
    expect(connectionOptions('rediss://user:pw@cache.example.com:6380')).toMatchObject({
      host: 'cache.example.com',
      port: 6380,
      username: 'user',
      password: 'pw',
      tls: {},
    });
  });
});
