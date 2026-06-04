const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// Block Metro from watching temp directories created by google-gax (firebase-admin dep on API server)
const { blockList } = config.resolver ?? {};
const defaultBlockList = Array.isArray(blockList) ? blockList : blockList ? [blockList] : [];

config.resolver = {
  ...config.resolver,
  blockList: [
    ...defaultBlockList,
    /node_modules\/.pnpm\/google-gax.*_tmp_.*/,
    /node_modules\/.pnpm\/.*_tmp_.*/,
  ],
  // Resolve workspace packages locally so EAS can build without the monorepo
  extraNodeModules: {
    "@workspace/api-client-react": path.resolve(__dirname, "lib/api-client-react"),
  },
};

// Force transform of ALL node_modules so Babel can transpile private class fields
// (#x, #y, #width, #height) that hermesc on Windows cannot handle natively.
// This ensures compatibility between local OTA updates and EAS Build.
config.transformer = {
  ...config.transformer,
  transformIgnorePatterns: [],
};

module.exports = config;
