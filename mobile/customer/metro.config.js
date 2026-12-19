const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const root = path.resolve(__dirname, '..');
const shared = path.resolve(__dirname, '../shared');
const localNodeModules = path.resolve(__dirname, 'node_modules');

// Pin react / react-dom / react-native to the local mobile/customer copies
// to avoid resolving the root node_modules copy (react@19.2.8 vs local 19.3.0).
const PINNED_MODULES = ['react', 'react-dom', 'react-native', 'react/jsx-runtime'];

config.watchFolders = [
  ...config.watchFolders,
  root,
  shared,
];

config.resolver.nodeModulesPaths = [
  localNodeModules,
  path.resolve(root, 'node_modules'),
];

config.resolver.extraNodeModules = new Proxy({}, {
  get: (target, name) => {
    if (name in target) return target[name];
    if (PINNED_MODULES.includes(name)) {
      const local = path.resolve(localNodeModules, name);
      try {
        require.resolve(local);
        return local;
      } catch { /* continue */ }
    }
    const paths = [
      path.resolve(localNodeModules, name),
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
