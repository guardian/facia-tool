module.exports = {
  moduleFileExtensions: ['ts', 'tsx', 'js'],
  testEnvironment: 'jsdom',
  transform: {
    // sanitize-html's dependencies are ESM-only, so they need converting to CommonJS.
    '/node_modules/(htmlparser2|entities|domhandler|domutils|domelementtype|dom-serializer)/.+\\.js$': [
      'babel-jest',
      { presets: [['@babel/preset-env', { targets: { node: 'current' } }]] },
    ],
    '^.+\\.(ts|tsx|js)$': 'ts-jest',
  },
  testMatch: ['<rootDir>/src/**/*.spec.+(ts|tsx|js)'],
  transformIgnorePatterns: [
    '<rootDir>/node_modules/(?!(panda-session|grid-util-js|htmlparser2|entities|domhandler|domutils|domelementtype|dom-serializer)/)',
  ],
  setupFiles: ['./config/setupTest.js'],
  moduleDirectories: ['<rootDir>/src', 'node_modules'],
  moduleNameMapper: {
    '@guardian/feast-multiplatform-backend-api': '<rootDir>/mocks/feastMultiplatformBackendApi.js',
    '\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$':
      '<rootDir>/mocks/fileMock.js',
    '\\.css$': '<rootDir>/mocks/styleMock.js',
  },
};
