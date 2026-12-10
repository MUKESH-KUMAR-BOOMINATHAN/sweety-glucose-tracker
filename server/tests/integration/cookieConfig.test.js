const request = require('supertest');
const { resetDb, closeDb } = require('../helpers/db');
const { defaultUser } = require('../helpers/auth');

// COOKIE_SECURE decides whether the login cookie gets the "Secure" flag (HTTPS only).
// config.js reads it once when it loads, so each test loads a fresh copy of the app.

const pools = [];

function loadAppWith(cookieSecure) {
  if (cookieSecure === undefined) delete process.env.COOKIE_SECURE;
  else process.env.COOKIE_SECURE = cookieSecure;

  let loaded;
  jest.isolateModules(() => {
    loaded = require('../../src/app');
    pools.push(require('../../src/db/pool').pool); // so we can close it afterwards
  });
  return loaded;
}

const loginCookie = async (app) => {
  const res = await request(app).post('/api/auth/register').send(defaultUser);
  return res.headers['set-cookie'].find((c) => c.startsWith('token='));
};

beforeEach(resetDb);
afterEach(() => {
  delete process.env.COOKIE_SECURE;
});
afterAll(async () => {
  await Promise.all(pools.map((pool) => pool.end()));
  await closeDb();
});

describe('login cookie "Secure" flag', () => {
  test('COOKIE_SECURE=true adds the Secure flag (HTTPS only)', async () => {
    const cookie = await loginCookie(loadAppWith('true'));

    expect(cookie).toMatch(/;\s*Secure/i);
  });

  test('COOKIE_SECURE=false leaves it off (for plain http://localhost)', async () => {
    const cookie = await loginCookie(loadAppWith('false'));

    expect(cookie).not.toMatch(/Secure/i);
  });

  test('not set: it follows NODE_ENV, and in tests that means off', async () => {
    const cookie = await loginCookie(loadAppWith(undefined));

    expect(cookie).not.toMatch(/Secure/i);
  });

  test('whatever the setting, the cookie stays httpOnly and SameSite=Lax', async () => {
    for (const setting of ['true', 'false']) {
      await resetDb();
      const cookie = await loginCookie(loadAppWith(setting));

      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
    }
  });

  test('with COOKIE_SECURE=true the policy still asks browsers to upgrade to https', async () => {
    const res = await request(loadAppWith('true')).get('/api/health');

    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
  });
});
