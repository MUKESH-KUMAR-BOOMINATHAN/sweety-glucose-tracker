const { pool } = require('../../src/db/pool');
const config = require('../../src/config');

// Safety net: refuse to wipe anything that is not clearly a test database.
function assertTestDatabase() {
  if (config.env !== 'test' || !/test/i.test(config.databaseUrl)) {
    throw new Error('Refusing to reset a database that is not the test database.');
  }
}

// Empty every table so each test starts from a clean slate.
async function resetDb() {
  assertTestDatabase();
  await pool.query('TRUNCATE users, readings, doctor_patients RESTART IDENTITY CASCADE');
}

// Close the pool so Jest can exit instead of hanging on open connections.
async function closeDb() {
  await pool.end();
}

module.exports = { pool, resetDb, closeDb };
