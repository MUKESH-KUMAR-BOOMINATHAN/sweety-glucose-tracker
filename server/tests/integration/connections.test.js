const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { addReading } = require('../helpers/readings');

beforeEach(resetDb);
afterAll(closeDb);

// Doctor accounts cannot be created without the invite code, so promote directly (as in doctor.test.js).
async function makeDoctor(name, email) {
  const { agent } = await registerAndLogin({ name, email });
  await pool.query("UPDATE users SET role = 'doctor' WHERE email = $1", [email]);
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  return { agent, id: rows[0].id };
}

async function makePatient(name, email) {
  const { agent } = await registerAndLogin({ name, email });
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  return { agent, id: rows[0].id };
}

async function setup() {
  const rao = await makeDoctor('Dr Rao', 'rao@test.com');
  const raina = await makeDoctor('Dr Raina', 'raina@test.com');
  const asha = await makePatient('Asha', 'asha@test.com');
  const ravi = await makePatient('Ravi', 'ravi@test.com');
  await addReading(asha.agent, { value: 150 }).expect(201);
  return { rao, raina, asha, ravi };
}

describe('searching for a doctor', () => {
  test('finds doctors by name or email, case-insensitively, and hides most of the email', async () => {
    const { asha } = await setup();

    const byName = (await asha.agent.get('/api/my-doctors/search?q=RAO').expect(200)).body.data;
    expect(byName).toEqual([{ id: expect.any(Number), name: 'Dr Rao', email: 'r***@test.com', status: null }]);

    const byEmail = (await asha.agent.get('/api/my-doctors/search?q=raina@test').expect(200)).body.data;
    expect(byEmail.map((d) => d.name)).toEqual(['Dr Raina']);

    const both = (await asha.agent.get('/api/my-doctors/search?q=dr ra').expect(200)).body.data;
    expect(both.map((d) => d.name)).toEqual(['Dr Raina', 'Dr Rao']);
  });

  test('only ever returns doctors, never patients, and needs 2 characters', async () => {
    const { asha } = await setup();
    expect((await asha.agent.get('/api/my-doctors/search?q=ravi').expect(200)).body.data).toEqual([]);
    expect((await asha.agent.get('/api/my-doctors/search?q=r').expect(200)).body.data).toEqual([]);
    expect((await asha.agent.get('/api/my-doctors/search').expect(200)).body.data).toEqual([]);
  });

  test('% and _ are searched literally, not as wildcards', async () => {
    const { asha } = await setup();
    expect((await asha.agent.get('/api/my-doctors/search?q=%25%25').expect(200)).body.data).toEqual([]);
    expect((await asha.agent.get('/api/my-doctors/search?q=d_ r').expect(200)).body.data).toEqual([]);
  });

  test('shows my own status with each doctor', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    const result = (await asha.agent.get('/api/my-doctors/search?q=dr ra').expect(200)).body.data;
    expect(result.map((d) => [d.name, d.status])).toEqual([['Dr Raina', null], ['Dr Rao', 'pending']]);
  });
});

describe('the connection request flow', () => {
  test('pending gives no access; accepting gives access; disconnecting removes it', async () => {
    const { asha, rao } = await setup();

    const sent = await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);
    expect(sent.body).toMatchObject({ name: 'Dr Rao', status: 'pending' });

    // Pending: the doctor sees a request, but no patient and no data.
    expect((await rao.agent.get('/api/doctor/requests').expect(200)).body.data).toEqual([
      { id: asha.id, name: 'Asha', email: 'asha@test.com', requestedAt: expect.any(String) },
    ]);
    expect((await rao.agent.get('/api/doctor/patients').expect(200)).body.data).toEqual([]);
    await rao.agent.get(`/api/doctor/patients/${asha.id}`).expect(404);
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(404);
    await rao.agent.get(`/api/doctor/patients/${asha.id}/reports`).expect(404);

    // The patient sees it as pending.
    expect((await asha.agent.get('/api/my-doctors').expect(200)).body.data).toEqual([
      { id: rao.id, name: 'Dr Rao', email: 'r***@test.com', status: 'pending', since: expect.any(String) },
    ]);

    // Accepted: access opens and the request disappears.
    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(204);
    expect((await rao.agent.get('/api/doctor/requests').expect(200)).body.data).toEqual([]);
    expect((await rao.agent.get('/api/doctor/patients').expect(200)).body.data[0]).toMatchObject({ name: 'Asha', readingCount: 1 });
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(200);
    expect((await asha.agent.get('/api/my-doctors').expect(200)).body.data[0].status).toBe('accepted');

    // The patient stops sharing: access ends at once.
    await asha.agent.delete(`/api/my-doctors/${rao.id}`).expect(204);
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(404);
    expect((await rao.agent.get('/api/doctor/patients').expect(200)).body.data).toEqual([]);
  });

  test('declining removes the request, gives no access, and the patient may ask again', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    await rao.agent.post(`/api/doctor/requests/${asha.id}/decline`).expect(204);

    expect((await rao.agent.get('/api/doctor/requests').expect(200)).body.data).toEqual([]);
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(404);
    expect((await asha.agent.get('/api/my-doctors').expect(200)).body.data).toEqual([]);
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);
  });

  test('a patient can cancel a pending request', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    await asha.agent.delete(`/api/my-doctors/${rao.id}`).expect(204);

    expect((await rao.agent.get('/api/doctor/requests').expect(200)).body.data).toEqual([]);
    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(404);
  });

  test('a repeated request is a 409 with a clear message', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    const again = await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(409);
    expect(again.body.error.message).toBe('You already sent a request to this doctor.');

    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(204);
    const connected = await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(409);
    expect(connected.body.error.message).toBe('You are already connected with this doctor.');
  });

  test('a doctor cannot answer a request twice, or one that was never sent to them', async () => {
    const { asha, rao, raina } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    await raina.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(404); // sent to Dr Rao, not Dr Raina
    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(204);
    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(404);
    await rao.agent.post(`/api/doctor/requests/${asha.id}/decline`).expect(404); // cannot undo an accepted connection
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(200); // still connected
    await rao.agent.post('/api/doctor/requests/abc/accept').expect(404);
  });

  test("one doctor's connections and requests are invisible to another", async () => {
    const { asha, rao, raina } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);
    await rao.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(204);

    expect((await raina.agent.get('/api/doctor/patients').expect(200)).body.data).toEqual([]);
    expect((await raina.agent.get('/api/doctor/requests').expect(200)).body.data).toEqual([]);
    await raina.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(404);
  });
});

describe('who may do what', () => {
  test('requesting needs a real doctor id', async () => {
    const { asha, ravi } = await setup();
    await asha.agent.post('/api/my-doctors').send({}).expect(400);
    await asha.agent.post('/api/my-doctors').send({ doctorId: 'abc' }).expect(400);
    await asha.agent.post('/api/my-doctors').send({ doctorId: 99999 }).expect(404);
    await asha.agent.post('/api/my-doctors').send({ doctorId: ravi.id }).expect(404); // a patient is not a doctor
    await asha.agent.delete('/api/my-doctors/99999').expect(404);
    await asha.agent.delete('/api/my-doctors/abc').expect(404);
  });

  test("a patient cannot cancel another patient's connection", async () => {
    const { asha, ravi, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    await ravi.agent.delete(`/api/my-doctors/${rao.id}`).expect(404);
    expect((await asha.agent.get('/api/my-doctors').expect(200)).body.data).toHaveLength(1);
  });

  test('patients cannot use doctor routes (even to accept their own request); doctors cannot use patient routes', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);

    await asha.agent.post(`/api/doctor/requests/${asha.id}/accept`).expect(403);
    await asha.agent.get('/api/doctor/requests').expect(403);
    await rao.agent.get('/api/my-doctors').expect(403);
    await rao.agent.get('/api/my-doctors/search?q=ra').expect(403);
    await rao.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(403);

    // ...and the request is still pending: nothing leaked through.
    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(404);
  });

  test('anonymous visitors get 401', async () => {
    await request(app).get('/api/my-doctors').expect(401);
    await request(app).get('/api/my-doctors/search?q=ra').expect(401);
    await request(app).get('/api/doctor/requests').expect(401);
  });

  test('the admin shortcut (assign) links a patient as already accepted, and upgrades a pending request', async () => {
    const { asha, rao } = await setup();
    await asha.agent.post('/api/my-doctors').send({ doctorId: rao.id }).expect(201);
    await require('../../src/services/doctorService').assign('rao@test.com', 'asha@test.com');

    await rao.agent.get(`/api/doctor/patients/${asha.id}/readings`).expect(200);
  });
});
