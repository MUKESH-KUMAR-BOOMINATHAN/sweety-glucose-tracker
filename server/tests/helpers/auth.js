const request = require('supertest');
const app = require('../../src/app');

const defaultUser = { name: 'Asha', email: 'asha@test.com', password: 'secret123' };

// Returns a supertest "agent": it remembers cookies, like a browser would.
async function registerAndLogin(overrides = {}) {
  const agent = request.agent(app);
  const user = { ...defaultUser, ...overrides };
  await agent.post('/api/auth/register').send(user).expect(201);
  return { agent, user };
}

module.exports = { defaultUser, registerAndLogin };
