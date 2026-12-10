const request = require('supertest');
const app = require('../../src/app');
const { resetDb, closeDb } = require('../helpers/db');
const { registerAndLogin } = require('../helpers/auth');
const { DEFAULT_TARGETS } = require('../../src/constants/profile');

let asha;
let ravi;

beforeEach(async () => {
  await resetDb();
  ({ agent: asha } = await registerAndLogin());
  ({ agent: ravi } = await registerAndLogin({ name: 'Ravi', email: 'ravi@test.com' }));
});
afterAll(closeDb);

test('requires login', async () => {
  expect((await request(app).get('/api/profile')).status).toBe(401);
  expect((await request(app).put('/api/profile').send({})).status).toBe(401);
});

test('a new user gets an empty profile with the standard targets', async () => {
  const res = await asha.get('/api/profile');

  expect(res.status).toBe(200);
  expect(res.body.profile).toEqual({
    birthDate: null, age: null, heightCm: null, weightKg: null, bmi: null, targets: DEFAULT_TARGETS,
  });
  expect(res.body.defaults).toEqual(DEFAULT_TARGETS);
});

test('saving stores the details, works out BMI, and returns the date as plain text', async () => {
  const res = await asha.put('/api/profile').send({
    birthDate: '1980-05-17', heightCm: 170, weightKg: 72, targets: { fastingHigh: 120, a1cGoal: 7.5 },
  });

  expect(res.status).toBe(200);
  expect(res.body.profile).toMatchObject({
    birthDate: '1980-05-17', heightCm: 170, weightKg: 72, bmi: 24.9,
    targets: { ...DEFAULT_TARGETS, fastingHigh: 120, a1cGoal: 7.5 },
  });
  expect(typeof res.body.profile.age).toBe('number');

  const again = await asha.get('/api/profile');
  expect(again.body.profile).toEqual(res.body.profile);
});

test('saving twice updates instead of failing', async () => {
  await asha.put('/api/profile').send({ heightCm: 170 }).expect(200);
  const res = await asha.put('/api/profile').send({ heightCm: 175 });

  expect(res.status).toBe(200);
  expect(res.body.profile.heightCm).toBe(175);
});

test('one user cannot see or change another user’s profile', async () => {
  await asha.put('/api/profile').send({ heightCm: 170, targets: { low: 80 } }).expect(200);

  const res = await ravi.get('/api/profile');
  expect(res.body.profile.heightCm).toBeNull();
  expect(res.body.profile.targets.low).toBe(DEFAULT_TARGETS.low);
});

test('invalid input is a 400 that names the field', async () => {
  const res = await asha.put('/api/profile').send({ targets: { veryLow: 80, low: 70 } });

  expect(res.status).toBe(400);
  expect(res.body.error).toEqual({ message: 'Very low limit must be below the low limit.', field: 'low' });
});
