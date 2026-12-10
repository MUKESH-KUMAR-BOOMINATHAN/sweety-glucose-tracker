const path = require('path');

require('dotenv').config({ quiet: true });

const isTest = process.env.NODE_ENV === 'test';

// In tests we must have a dedicated test database, so we never fall back to the dev one.
const required = ['JWT_SECRET', isTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

module.exports = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  databaseUrl: isTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  // bcrypt is slow on purpose (that is its security). Tests create many users, so use the
  // minimum cost there; real runs use 10.
  bcryptCost: isTest ? 4 : 10,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  // The login cookie is HTTPS-only ("Secure") in production. Set COOKIE_SECURE=false to run a
  // production build over plain http://localhost, for example the Docker demo, because some
  // browsers refuse a Secure cookie on plain http.
  cookieSecure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production',
  // Folder holding the built React app. When it exists, the server serves it too (Docker).
  staticDir: process.env.STATIC_DIR || path.join(__dirname, '..', 'public'),
  // Redis (report cache and background jobs). Optional: without it the app still works.
  // Never used in tests: they must not depend on (or fill) a developer's Redis.
  redisUrl: isTest ? '' : process.env.REDIS_URL || '',
  // When the daily reminder job runs (cron syntax, in APP_TIMEZONE). Default: every day at 8 PM.
  reminderCron: process.env.REMINDER_CRON || '0 20 * * *',
  // Secret code that allows signing up as a doctor. Empty = doctor sign-up is switched off. It is
  // never sent to the browser; whoever knows it (the admin) hands it to real doctors.
  doctorInviteCode: process.env.DOCTOR_INVITE_CODE || '',
  // The seed script refuses to run in production unless this is explicitly "true".
  allowDemoSeed: process.env.ALLOW_DEMO_SEED === 'true',
};
