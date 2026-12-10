const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');

const CODE = 'correct-horse-battery';
const doctorBody = (overrides = {}) => ({
  name: 'Dr Rao',
  email: 'rao@test.com',
  password: 'secret123',
  role: 'doctor',
  inviteCode: CODE,
  ...overrides,
});

beforeEach(async () => {
  await resetDb();
  config.doctorInviteCode = CODE;
});
afterAll(async () => {
  config.doctorInviteCode = '';
  await closeDb();
});

describe('doctor sign-up with an invite code', () => {
  test('the right code creates a doctor who can log in and use doctor routes', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send(doctorBody()).expect(201);

    expect(res.body).toMatchObject({ email: 'rao@test.com', role: 'doctor' });
    await agent.get('/api/doctor/patients').expect(200);
  });

  test.each([
    ['a wrong code', { inviteCode: 'wrong' }],
    ['a missing code', { inviteCode: undefined }],
    ['an empty code', { inviteCode: '' }],
    ['a code of different length', { inviteCode: CODE + 'x' }],
  ])('%s is refused with 403 and creates no account', async (_name, overrides) => {
    const res = await request(app).post('/api/auth/register').send(doctorBody(overrides)).expect(403);

    expect(res.body.error).toEqual({ message: 'That doctor invite code is not valid.', field: 'inviteCode' });
    expect((await pool.query('SELECT 1 FROM users')).rowCount).toBe(0);
  });

  test('when no invite code is configured, doctor sign-up is off (even for an empty code)', async () => {
    config.doctorInviteCode = '';
    await request(app).post('/api/auth/register').send(doctorBody({ inviteCode: '' })).expect(403);
    await request(app).post('/api/auth/register').send(doctorBody({ inviteCode: undefined })).expect(403);
  });

  test('a wrong code is refused before the email is checked, so it cannot reveal registered emails', async () => {
    await registerAndLogin({ email: 'rao@test.com' });
    const res = await request(app).post('/api/auth/register').send(doctorBody({ inviteCode: 'wrong' })).expect(403);
    expect(res.body.error.field).toBe('inviteCode');
  });

  test('an invite code on a patient sign-up is ignored, and an unknown role is rejected', async () => {
    const patient = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha', email: 'a@test.com', password: 'secret123', inviteCode: CODE })
      .expect(201);
    expect(patient.body.role).toBe('patient');

    const bad = await request(app)
      .post('/api/auth/register')
      .send({ name: 'X', email: 'x@test.com', password: 'secret123', role: 'admin' })
      .expect(400);
    expect(bad.body.error.field).toBe('role');
  });
});
