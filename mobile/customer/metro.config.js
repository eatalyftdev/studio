const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch mobile/customer and mobile/shared without scanning the entire Next.js root tree
config.watchFolders = [
  projectRoot,
  path.resolve(workspaceRoot, 'mobile/shared'),
];

// Resolve packages from mobile/customer/node_modules first, then root node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

config.resolver.extraNodeModules = {
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
};

config.resolver.disableHierarchicalLookup = false;

module.exports = config;