// Runs once before the whole test run: make sure the TEST database has the latest schema.
module.exports = async () => {
  process.env.NODE_ENV = 'test'; // so config.js picks TEST_DATABASE_URL
  const { migrate } = require('../src/db/migrate');
  const { pool } = require('../src/db/pool');
  await migrate();
  await pool.end();
};
