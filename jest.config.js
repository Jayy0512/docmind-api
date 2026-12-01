/**
 * jest.config.js
 *
 * Jest configuration.
 *
 * We use Babel to transpile ES modules to CommonJS for Jest.
 * This avoids the --experimental-vm-modules flag which causes OOM on Node 24
 * due to per-module VM context overhead.
 */

export default {
  // Babel transforms ESM import/export → CJS require() so Jest can run them
  transform: {
    '^.+\\.js$': 'babel-jest',
  },

  // Pattern for test files
  testMatch: ['**/tests/**/*.test.js'],

  testEnvironment: 'node',

  // Inject env vars before any test module loads
  setupFiles: ['./tests/setup.js'],
};
