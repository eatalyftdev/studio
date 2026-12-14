const path = require('path');
const fs = require('fs');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

function resolveSingle(pkgName) {
  const localPkg = path.join(projectRoot, 'node_modules', pkgName);
  if (fs.existsSync(localPkg)) return localPkg;
  return path.join(workspaceRoot, 'node_modules', pkgName);
}

config.resolver.extraNodeModules = new Proxy(
  {},
  {
    get: (_, name) => resolveSingle(String(name)),
  },
);

module.exports = config;