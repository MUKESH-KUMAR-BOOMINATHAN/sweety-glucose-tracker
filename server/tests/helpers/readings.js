const baseReading = { date: '2026-10-15', slot: 'after_lunch', value: 145 };

// Create a reading through the API as the given (logged-in) agent.
const addReading = (agent, overrides = {}) =>
  agent.post('/api/readings').send({ ...baseReading, ...overrides });

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];

// Fill a whole day with all four slots.
async function fillDay(agent, date = baseReading.date) {
  for (const slot of SLOTS) {
    await addReading(agent, { date, slot }).expect(201);
  }
}

module.exports = { baseReading, addReading, fillDay, SLOTS };
