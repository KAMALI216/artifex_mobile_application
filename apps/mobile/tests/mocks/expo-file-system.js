const fileMemory = new Map();

module.exports = {
  documentDirectory: '/mock/documents/',
  cacheDirectory: '/mock/cache/',
  EncodingType: {
    UTF8: 'utf8',
    Base64: 'base64',
  },
  writeAsStringAsync: jest.fn().mockImplementation((path, content) => {
    fileMemory.set(path, content);
    return Promise.resolve();
  }),
  readAsStringAsync: jest.fn().mockImplementation((path) => {
    if (fileMemory.has(path)) {
      return Promise.resolve(fileMemory.get(path));
    }
    // Fallback valid base64 for test mock paths
    if (path.includes('/mock/')) {
      return Promise.resolve('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
    }
    return Promise.resolve(null);
  }),
  deleteAsync: jest.fn().mockImplementation((path) => {
    fileMemory.delete(path);
    return Promise.resolve();
  }),
  getInfoAsync: jest.fn().mockImplementation((path) => {
    const exists = fileMemory.has(path) || path.includes('/mock/');
    return Promise.resolve({ exists, isDirectory: false, size: exists ? ((fileMemory.get(path) || '').length || 100) : 0 });
  }),
  makeDirectoryAsync: jest.fn().mockResolvedValue(undefined),
  copyAsync: jest.fn().mockResolvedValue(undefined),
  moveAsync: jest.fn().mockResolvedValue(undefined),
  downloadAsync: jest.fn().mockResolvedValue({ uri: '/mock/downloaded', status: 200 }),
};
