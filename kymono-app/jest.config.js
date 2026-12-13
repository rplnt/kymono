/** @type {import('jest').Config} */
export default {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/src/test/styleMock.ts',
    '\\.png$': '<rootDir>/src/test/imageMock.ts',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Each test starts with clean mock call history; implementations set in setupTests survive.
  clearMocks: true,
}
