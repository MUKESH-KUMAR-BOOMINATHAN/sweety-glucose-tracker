module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  globalSetup: './tests/globalSetup.js', // runs once before all tests
  verbose: true,
  // Tests talk to a real database. Jest's default of 5 seconds can be too tight on a slow
  // machine (for example right after Docker starts), so allow more time per test.
  testTimeout: 20000,
};
