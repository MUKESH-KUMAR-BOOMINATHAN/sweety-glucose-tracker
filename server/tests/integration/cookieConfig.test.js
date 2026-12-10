const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config');
const { resetDb, closeDb } = require('../helpers/db');
const { defaultUser } = require('../helpers/auth');

// COOKIE_SECURE decides whether the login cookie gets the "Secure" flag (HTTPS only).
//
// Two things are tested separately, and cheaply:
//  1. how config.js turns the environment variable into true/false (loads only config.js), and
//  2. what the routes do with that setting (replaces the value on the one shared config object).
// Only the security-header test needs a freshly loaded app, because that header is built at start-up.

const configWith = (cookieSecure, nodeEnv = 'test') => {
  const saved = { COOKIE_SECURE: process.env.COOKIE_SECURE, NODE_ENV: process.env.NODE_ENV };
  if (cookieSecure === undefined) delete process.env.COOKIE_SECURE;
  else process.env.COOKIE_SECURE = cookieSecure;
  process.env.NODE_ENV = nodeEnv;
  try {
    let loaded;
    jest.isolateModules(() => {
      loaded = require('../../src/config');
    });
    return loaded;
  } finally {
    Object.entries(saved).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
};

const registerCookie = async () => {
  const res = await request(app).post('/api/auth/register').send(defaultUser);
  return res.headers['set-cookie'].find((c) => c.startsWith('token='));
};

beforeEach(resetDb);
afterAll(closeDb);

describe('config: how COOKIE_SECURE is read', () => {
  test.each([
    ['true', 'test', true],
    ['false', 'test', false],
    ['false', 'production', false], // the Docker demo: a production build over plain http
    ['true', 'development', true],
  ])('COOKIE_SECURE=%s with NODE_ENV=%s -> %s', (setting, env, expected) => {
    expect(configWith(setting, env).cookieSecure).toBe(expected);
  });

  test('when not set, it follows NODE_ENV: on in production, off otherwise', () => {
    expect(configWith(undefined, 'production').cookieSecure).toBe(true);
    expect(configWith(undefined, 'development').cookieSecure).toBe(false);
    expect(configWith(undefined, 'test').cookieSecure).toBe(false);
  });
});

describe('login cookie "Secure" flag', () => {
  test('is added when the setting is on (HTTPS only)', async () => {
    const replaced = jest.replaceProperty(config, 'cookieSecure', true);
    try {
      expect(await registerCookie()).toMatch(/;\s*Secure/i);
    } finally {
      replaced.restore();
    }
  });

  test('is left off when the setting is off (plain http://localhost)', async () => {
    const replaced = jest.replaceProperty(config, 'cookieSecure', false);
    try {
      expect(await registerCookie()).not.toMatch(/Secure/i);
    } finally {
      replaced.restore();
    }
  });

  test('whatever the setting, the cookie stays httpOnly and SameSite=Lax', async () => {
    for (const setting of [true, false]) {
      await resetDb();
      const replaced = jest.replaceProperty(config, 'cookieSecure', setting);
      try {
        const cookie = await registerCookie();
        expect(cookie).toMatch(/HttpOnly/i);
        expect(cookie).toMatch(/SameSite=Lax/i);
      } finally {
        replaced.restore();
      }
    }
  });
});

describe('logging out clears the cookie with the same settings', () => {
  test.each([true, false])('with the Secure setting %s', async (setting) => {
    const replaced = jest.replaceProperty(config, 'cookieSecure', setting);
    try {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(defaultUser).expect(201);

      const res = await agent.post('/api/auth/logout');
      const cleared = res.headers['set-cookie'].find((c) => c.startsWith('token='));

      expect(res.status).toBe(204);
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/); // an expiry in the past removes it
      // A browser only replaces a cookie if the clearing one has matching settings.
      expect(cleared).toMatch(/HttpOnly/i);
      expect(cleared).toMatch(/SameSite=Lax/i);
      expect(/;\s*Secure/i.test(cleared)).toBe(setting);
    } finally {
      replaced.restore();
    }
  });
});

describe('security headers follow the same setting', () => {
  // The Content-Security-Policy is built once when the app starts, so this needs a fresh app.
  const freshApp = (cookieSecure) => {
    process.env.COOKIE_SECURE = cookieSecure;
    let loaded;
    let pool;
    jest.isolateModules(() => {
      loaded = require('../../src/app');
      pool = require('../../src/db/pool').pool;
    });
    delete process.env.COOKIE_SECURE;
    return { loaded, pool };
  };

  test('with COOKIE_SECURE=true the policy asks browsers to upgrade requests to https', async () => {
    const { loaded, pool } = freshApp('true');
    const res = await request(loaded).get('/api/health');
    await pool.end();

    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
  });

  test('with COOKIE_SECURE=false it does not (so http://localhost keeps working)', async () => {
    const { loaded, pool } = freshApp('false');
    const res = await request(loaded).get('/api/health');
    await pool.end();

    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
  });
});
