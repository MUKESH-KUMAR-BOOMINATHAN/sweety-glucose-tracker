const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading } = require('../helpers/readings');
const doctorService = require('../../src/services/doctorService');

beforeEach(resetDb);
afterAll(closeDb);

// Doctor accounts cannot be created through the API, so promote one directly, like make-doctor does.
async function makeDoctor(email = 'doc@test.com') {
  const { agent } = await registerAndLogin({ name: 'Dr Who', email });
  await pool.query("UPDATE users SET role = 'doctor' WHERE email = $1", [email]);
  return agent;
}

async function setup() {
  const doctor = await makeDoctor();
  const { agent: patient } = await registerAndLogin({ name: 'Asha', email: 'asha@test.com' });
  const { agent: other } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' });
  await addReading(patient, { value: 150 }).expect(201);
  await addReading(other, { value: 300 }).expect(201);
  await doctorService.assign('doc@test.com', 'asha@test.com');
  const { rows } = await pool.query("SELECT id, email FROM users WHERE email IN ('asha@test.com','ravi@test.com')");
  const id = (email) => rows.find((r) => r.email === email).id;
  return { doctor, patient, other, ashaId: id('asha@test.com'), raviId: id('ravi@test.com') };
}

describe('doctor role', () => {
  test('sign-up as a doctor without a valid invite is refused (see doctorSignup.test.js)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sneaky', email: 's@test.com', password: 'secret123', role: 'doctor' })
      .expect(403);
    expect(res.body.error.field).toBe('inviteCode');
    expect((await pool.query('SELECT 1 FROM users')).rowCount).toBe(0);
  });

  test('/me tells the client the role', async () => {
    const doctor = await makeDoctor();
    expect((await doctor.get('/api/auth/me').expect(200)).body.role).toBe('doctor');
  });

  test('patients get 403 on doctor routes, anonymous gets 401', async () => {
    const { patient } = await setup();
    await patient.get('/api/doctor/patients').expect(403);
    await request(app).get('/api/doctor/patients').expect(401);
  });

  test('a doctor lists only the assigned patients', async () => {
    const { doctor } = await setup();
    const res = await doctor.get('/api/doctor/patients').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ name: 'Asha', readingCount: 1 });
  });

  test('a doctor sees the assigned patient readings and report', async () => {
    const { doctor, ashaId } = await setup();
    const readings = await doctor.get(`/api/doctor/patients/${ashaId}/readings`).expect(200);
    expect(readings.body.data.map((r) => r.value)).toEqual([150]);

    const report = await doctor.get(`/api/doctor/patients/${ashaId}/reports?date=2026-10-15`).expect(200);
    expect(report.body.daily.stats).toMatchObject({ count: 1, highest: 150 });

    const detail = await doctor.get(`/api/doctor/patients/${ashaId}`).expect(200);
    expect(detail.body.patient.name).toBe('Asha');
    expect(detail.body.profile.targets).toBeDefined();
  });

  test('an unassigned or unknown patient is a 404', async () => {
    const { doctor, raviId } = await setup();
    await doctor.get(`/api/doctor/patients/${raviId}/readings`).expect(404);
    await doctor.get(`/api/doctor/patients/${raviId}/reports`).expect(404);
    await doctor.get('/api/doctor/patients/99999').expect(404);
    await doctor.get('/api/doctor/patients/abc').expect(404);
  });

  test('a doctor cannot change patient data', async () => {
    const { doctor, ashaId } = await setup();
    await doctor.post(`/api/doctor/patients/${ashaId}/readings`).send({}).expect(404);
    await doctor.delete(`/api/doctor/patients/${ashaId}/readings`).expect(404);
  });

  test('another doctor does not see the patient', async () => {
    const { ashaId } = await setup();
    const doctor2 = await makeDoctor('doc2@test.com');
    await doctor2.get(`/api/doctor/patients/${ashaId}/readings`).expect(404);
  });

  test('assign rejects a non-doctor and a non-patient', async () => {
    await setup();
    await expect(doctorService.assign('asha@test.com', 'ravi@test.com')).rejects.toThrow('not a doctor');
    await expect(doctorService.assign('doc@test.com', 'doc@test.com')).rejects.toThrow('not a patient');
  });
});
