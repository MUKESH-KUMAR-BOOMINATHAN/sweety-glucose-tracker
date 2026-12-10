module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  globalSetup: './tests/globalSetup.js', // runs once before all tests
  verbose: true,
  // Tests talk to a real database. Jest's default of 5 seconds can be too tight on a slow
  // machine (right after Docker starts, or on a fresh install where antivirus scans every new
  // file), so allow generous time per test. A healthy run takes roughly 1 to 2 minutes in total.
  testTimeout: 60000,
};
