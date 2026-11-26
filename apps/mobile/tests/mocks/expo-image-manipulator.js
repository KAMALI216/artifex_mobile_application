module.exports = {
  manipulateAsync: jest.fn().mockImplementation((uri, actions, options) => {
    return Promise.resolve({
      uri: uri + '?cropped=true',
      width: 500,
      height: 500,
    });
  }),
  SaveFormat: {
    JPEG: 'jpeg',
    PNG: 'png',
    WEBP: 'webp',
  },
};
