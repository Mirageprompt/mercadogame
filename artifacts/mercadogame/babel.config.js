module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { unstable_transformImportMeta: true }]],
    plugins: [
      // React Native core ships DOMRectReadOnly with private class fields (#x, #y,
      // #width, #height). The bundled Windows hermesc v0.12.0 cannot compile these,
      // so transpile them down to WeakMap-based private state before Hermes runs.
      ["@babel/plugin-transform-private-methods", { loose: true }],
      ["@babel/plugin-transform-class-properties", { loose: true }],
    ],
  };
};
