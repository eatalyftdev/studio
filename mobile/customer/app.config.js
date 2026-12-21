const base = require('./app.json').expo;

const easProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || process.env.EAS_PROJECT_ID;
const androidGoogleServices = process.env.GOOGLE_SERVICES_JSON;
const iosGoogleServices = process.env.GOOGLE_SERVICE_INFO_PLIST;

module.exports = {
  ...base,
  owner: process.env.EXPO_OWNER || base.owner,
  android: {
    ...base.android,
    googleServicesFile: androidGoogleServices || undefined,
  },
  ios: {
    ...base.ios,
    googleServicesFile: iosGoogleServices || undefined,
  },
  extra: {
    ...base.extra,
    eas: {
      ...(base.extra && base.extra.eas ? base.extra.eas : {}),
      ...(easProjectId ? { projectId: easProjectId } : {}),
    },
  },
};
