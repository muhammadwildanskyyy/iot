module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
    ],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './src',
            '@services': './src/services',
            '@store': './src/store',
            '@hooks': './src/hooks',
            '@components': './src/components',
            '@screens': './src/screens',
            '@types': './src/types',
            '@constants': './src/constants',
          },
        },
      ],
    ],
  };
};
