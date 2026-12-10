const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading } = require('../helpers/readings');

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

describe('a patient shares readings with a doctor', () => {
  async function setup() {
    const doctor = request.agent(app);
    await doctor.post('/api/auth/register').send(doctorBody()).expect(201);
    const { agent: patient } = await registerAndLogin({ name: 'Asha', email: 'asha@test.com' });
    await addReading(patient, { value: 150 }).expect(201);
    const { rows } = await pool.query("SELECT id FROM users WHERE email = 'asha@test.com'");
    return { doctor, patient, patientId: rows[0].id };
  }

  test('before sharing the doctor sees nothing; after sharing they see the patient; after stopping they lose access', async () => {
    const { doctor, patient, patientId } = await setup();
    expect((await doctor.get('/api/doctor/patients').expect(200)).body.data).toEqual([]);
    await doctor.get(`/api/doctor/patients/${patientId}/readings`).expect(404);

    const shared = await patient.post('/api/my-doctors').send({ email: 'RAO@test.com ' }).expect(201); // case and spaces forgiven
    expect(shared.body).toMatchObject({ name: 'Dr Rao', email: 'rao@test.com' });

    expect((await doctor.get('/api/doctor/patients').expect(200)).body.data[0]).toMatchObject({ name: 'Asha', readingCount: 1 });
    await doctor.get(`/api/doctor/patients/${patientId}/readings`).expect(200);

    const list = (await patient.get('/api/my-doctors').expect(200)).body.data;
    expect(list).toHaveLength(1);
    await patient.delete(`/api/my-doctors/${list[0].id}`).expect(204);

    expect((await patient.get('/api/my-doctors').expect(200)).body.data).toEqual([]);
    await doctor.get(`/api/doctor/patients/${patientId}/readings`).expect(404);
    await doctor.get(`/api/doctor/patients/${patientId}/reports`).expect(404);
  });

  test('sharing twice is a 409, an unknown email or a patient email is a 404', async () => {
    const { patient } = await setup();
    await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' });

    await patient.post('/api/my-doctors').send({ email: 'rao@test.com' }).expect(201);
    const twice = await patient.post('/api/my-doctors').send({ email: 'rao@test.com' }).expect(409);
    expect(twice.body.error).toEqual({ message: 'You already share your readings with this doctor.', field: 'email' });

    const unknown = await patient.post('/api/my-doctors').send({ email: 'nobody@test.com' }).expect(404);
    expect(unknown.body.error.field).toBe('email');
    await patient.post('/api/my-doctors').send({ email: 'ravi@test.com' }).expect(404); // a patient is not a doctor
  });

  test('validates the email', async () => {
    const { patient } = await setup();
    await patient.post('/api/my-doctors').send({}).expect(400);
    await patient.post('/api/my-doctors').send({ email: 'not-an-email' }).expect(400);
  });

  test("one patient cannot stop another patient's sharing", async () => {
    const { patient } = await setup();
    await patient.post('/api/my-doctors').send({ email: 'rao@test.com' }).expect(201);
    const { agent: other } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' });
    const { rows } = await pool.query("SELECT id FROM users WHERE email = 'rao@test.com'");

    await other.delete(`/api/my-doctors/${rows[0].id}`).expect(404);
    expect((await patient.get('/api/my-doctors').expect(200)).body.data).toHaveLength(1);
    await other.delete('/api/my-doctors/abc').expect(404);
  });

  test('only patients can use these routes; anonymous gets 401', async () => {
    const { doctor } = await setup();
    await doctor.get('/api/my-doctors').expect(403);
    await doctor.post('/api/my-doctors').send({ email: 'rao@test.com' }).expect(403);
    await request(app).get('/api/my-doctors').expect(401);
  });
});
