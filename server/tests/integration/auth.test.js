const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');
const config = require('../../src/config');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { defaultUser, registerAndLogin } = require('../helpers/auth');

beforeEach(resetDb); // every test starts with empty tables
afterAll(closeDb);

const cookieOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('token='));

describe('POST /api/auth/register', () => {
  test('creates the account, logs the user in and never returns the password', async () => {
    const res = await request(app).post('/api/auth/register').send(defaultUser);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), name: 'Asha', email: 'asha@test.com', role: 'patient' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });

  test('sets an httpOnly, sameSite=Lax cookie', async () => {
    const res = await request(app).post('/api/auth/register').send(defaultUser);
    const cookie = cookieOf(res);

    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  test('stores a bcrypt hash, never the plain-text password', async () => {
    await request(app).post('/api/auth/register').send(defaultUser);
    const { rows } = await pool.query('SELECT password_hash FROM users');

    expect(rows[0].password_hash).not.toBe(defaultUser.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$\d{2}\$/); // bcrypt format
  });

  test('normalises the email (trim + lowercase)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...defaultUser, email: '  Asha@TEST.com ' });

    expect(res.body.email).toBe('asha@test.com');
  });

  test('rejects a duplicate email, even with different letter case', async () => {
    await request(app).post('/api/auth/register').send(defaultUser);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...defaultUser, email: 'ASHA@test.com' });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      message: 'An account with this email already exists.',
      field: 'email',
    });
  });

  test.each([
    ['name', { name: '' }, 'Please enter your name.'],
    ['email', { email: 'not-an-email' }, 'Please enter a valid email address.'],
    ['password', { password: 'short' }, 'Password must be at least 8 characters.'],
  ])('rejects an invalid %s with 400 and a clear message', async (field, bad, message) => {
    const res = await request(app).post('/api/auth/register').send({ ...defaultUser, ...bad });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ message, field });
  });

  test('answers broken JSON with a 400 JSON error, not a stack trace', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Request body must be valid JSON.');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(defaultUser);
  });

  test('logs in with the right credentials and sets the cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: defaultUser.email, password: defaultUser.password });

    expect(res.status).toBe(200);
    expect(res.body.email).toBe(defaultUser.email);
    expect(cookieOf(res)).toMatch(/HttpOnly/i);
  });

  test('email is case-insensitive', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ASHA@Test.com', password: defaultUser.password });

    expect(res.status).toBe(200);
  });

  test('wrong password and unknown email give the SAME generic 401 message', async () => {
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: defaultUser.email, password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@test.com', password: 'whatever123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.message).toBe('Invalid email or password.');
    expect(cookieOf(wrongPassword)).toBeUndefined();
  });

  test('requires both email and password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: defaultUser.email });

    expect(res.status).toBe(400);
    expect(res.body.error.field).toBe('password');
  });
});

describe('GET /api/auth/me', () => {
  test('returns 401 when not logged in', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Please log in.');
  });

  test('returns the current user when logged in', async () => {
    const { agent } = await registerAndLogin();
    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: expect.any(Number), name: 'Asha', email: 'asha@test.com', role: 'patient' });
  });

  test('rejects a forged token', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'token=abc.def.ghi');

    expect(res.status).toBe(401);
  });

  test('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ sub: '1' }, 'not-the-real-secret');
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${forged}`);

    expect(res.status).toBe(401);
  });

  test('rejects an expired token', async () => {
    const { rows } = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ('E', 'e@test.com', 'x') RETURNING id",
    );
    const expired = jwt.sign({ sub: String(rows[0].id) }, config.jwtSecret, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${expired}`);

    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  test('rejects a valid token whose user no longer exists', async () => {
    const { agent } = await registerAndLogin();
    await pool.query('DELETE FROM users');
    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  test('clears the cookie so the user is logged out', async () => {
    const { agent } = await registerAndLogin();

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(204);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});

describe('unknown routes', () => {
  test('return a JSON 404 in the standard error shape', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route not found.' } });
  });
});
