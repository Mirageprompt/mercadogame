module.exports = function (api) {
  api.cache(true);
  return {
    presets: [[
      "babel-preset-expo",
      {
        unstable_transformImportMeta: true,
        // Disable React Compiler: it generates private class fields (#x, #y, etc.)
        // which the Windows hermesc v0.12.0 cannot compile.
        "react-compiler": false,
      }
    ]],
  };
};
