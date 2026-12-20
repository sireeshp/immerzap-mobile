const project = (name, extra) => ({
  displayName: name,
  preset: 'jest-expo/ios',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: [`<rootDir>/tests/${name}/**/*.test.ts?(x)`],
  setupFiles: ['<rootDir>/tests/setup.js'],
  ...extra,
});

module.exports = {
  projects: [
    project('unit'),
    // These two run the app against the real API (tests/server.js starts it).
    project('e2e', { setupFiles: ['<rootDir>/tests/setup.js', '<rootDir>/tests/liveFetch.js'], globalSetup: '<rootDir>/tests/server.js', globalTeardown: '<rootDir>/tests/serverStop.js' }),
    project('smoke', { setupFiles: ['<rootDir>/tests/setup.js', '<rootDir>/tests/liveFetch.js'], globalSetup: '<rootDir>/tests/server.js', globalTeardown: '<rootDir>/tests/serverStop.js' }),
  ],
};
