module.exports = function (api) {
  api.cache(true);
  return {
    presets: [[
      "babel-preset-expo",
      {
        unstable_transformImportMeta: true,
        // Force the legacy Hermes transform profile (hermes-v0). It fully
        // transpiles modern class syntax — private fields (#x), static blocks,
        // and class declarations — down to ES5 that the bundled Windows
        // hermesc v0.12.0 can compile. Without this, the default 'hermes-stable'
        // profile keeps modern syntax and the old hermesc fails.
        unstable_transformProfile: "hermes-v0",
      },
    ]],
  };
};
