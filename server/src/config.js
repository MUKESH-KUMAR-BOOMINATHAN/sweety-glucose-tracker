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
};
