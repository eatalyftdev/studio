const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const root = path.resolve(__dirname, '..');
const shared = path.resolve(__dirname, '../shared');

config.watchFolders = [
  ...config.watchFolders,
  root,
  shared,
];

config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(root, 'node_modules'),
];

config.resolver.extraNodeModules = new Proxy({}, {
  get: (target, name) => {
    if (name in target) return target[name];
    const paths = [
      path.resolve(__dirname, 'node_modules', name),
      path.resolve(root, 'node_modules', name),
    ];
    for (const p of paths) {
      try {
        require.resolve(p);
        return p;
      } catch { /* continue */ }
    }
    return null;
  },
});

module.exports = config;
