module.exports = {
  testEnvironment: 'node',
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', { tsconfig: { jsx: 'react', esModuleInterop: true, skipLibCheck: true } }],
  },
  moduleNameMapper: {
    '^expo-file-system$': '<rootDir>/tests/mocks/expo-file-system.js',
    '^expo-image-manipulator$': '<rootDir>/tests/mocks/expo-image-manipulator.js',
    '^expo-constants$': '<rootDir>/tests/mocks/expo-constants.js',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^~/(.*)$': '<rootDir>/$1',
  },
  testMatch: ['**/tests/**/*.test.(ts|tsx)'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
};
