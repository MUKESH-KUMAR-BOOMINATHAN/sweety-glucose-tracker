const bcrypt = require('bcrypt');
const { pool } = require('./pool');
const config = require('../config');
const { generateReadings } = require('./seedData');
const cache = require('../cache/cache');
const doctorService = require('../services/doctorService');
const { getReportRanges, todayInTz } = require('../utils/dates');

// The demo account the reviewer can log in with. These are published on purpose (README),
// so they must never be used for a real account.
const DEMO_USER = { name: 'Demo Patient', email: 'demo@sweety.app', password: 'Demo@1234' };
// A demo doctor who can view the demo patient's reports. Also published on purpose.
const DEMO_DOCTOR = { name: 'Dr. Demo', email: 'doctor@sweety.app', password: 'Doctor@1234' };

// Creates (or refreshes) the demo user and gives them readings for the whole previous month
// plus the current month up to `today`, so every report has data on first login.
// Safe to run repeatedly: it always ends in the same state, with no duplicates.
async function seed({ today = todayInTz() } = {}) {
  // Demo data must never land in a real production database by accident. The Docker demo is the
  // one deliberate exception, and opts in with ALLOW_DEMO_SEED=true.
  if (config.env === 'production' && !config.allowDemoSeed) {
    throw new Error('Refusing to seed demo data when NODE_ENV=production (set ALLOW_DEMO_SEED=true to allow).');
  }

  await cache.warmUp(); // so the cache clear at the end really reaches Redis
  const { previousMonth } = getReportRanges(today);
  const readings = generateReadings(previousMonth.from, today);
  const passwordHash = await bcrypt.hash(DEMO_USER.password, config.bcryptCost);

  const client = await pool.connect();
  try {
    await client.query('BEGIN'); // all-or-nothing: never leave a half-seeded demo user

    // Create the user, or refresh the name and password if it already exists.
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [DEMO_USER.name, DEMO_USER.email, passwordHash],
    );
    const userId = rows[0].id;

    // Only the demo user's readings are replaced. Other users are never touched.
    await client.query('DELETE FROM readings WHERE user_id = $1', [userId]);

    // One INSERT for all rows: unnest() turns three arrays into rows.
    await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value_mgdl)
       SELECT $1, d, s, v FROM unnest($2::date[], $3::text[], $4::int[]) AS t(d, s, v)`,
      [userId, readings.map((r) => r.date), readings.map((r) => r.slot), readings.map((r) => r.value)],
    );

    // The demo doctor: created or refreshed the same way, then assigned to the demo patient.
    const doctorHash = await bcrypt.hash(DEMO_DOCTOR.password, config.bcryptCost);
    await client.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'doctor')
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = 'doctor'`,
      [DEMO_DOCTOR.name, DEMO_DOCTOR.email, doctorHash],
    );

    await client.query('COMMIT');
    await doctorService.assign(DEMO_DOCTOR.email, DEMO_USER.email);
    await cache.clearReports(userId); // the readings were replaced behind the API's back
    return { userId, readingCount: readings.length, from: previousMonth.from, to: today };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { seed, DEMO_USER, DEMO_DOCTOR };

// Run directly with `npm run seed`; importing this file (e.g. from tests) does not run it.
if (require.main === module) {
  seed()
    .then(({ readingCount, from, to }) => {
      console.log(`Seeded demo user ${DEMO_USER.email} (password: ${DEMO_USER.password})`);
      console.log(`Seeded demo doctor ${DEMO_DOCTOR.email} (password: ${DEMO_DOCTOR.password}), assigned to the demo user`);
      console.log(`${readingCount} readings from ${from} to ${to}`);
    })
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await cache.close();
      await pool.end();
    });
}
