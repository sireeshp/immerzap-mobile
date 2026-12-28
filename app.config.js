// Google's native plugin needs the iOS client id, so it is only added once one is set in app.json.
module.exports = ({ config: base }) => {
  // The screenshot script points the app at a local API with this; nothing else sets it.
  // The website build for another environment (QA) points at its own API with API_BASE_URL.
  const shots = process.env.API_BASE_URL ? { ...base, extra: { ...base.extra, apiBaseUrl: process.env.API_BASE_URL } } : process.env.SHOTS_API_URL ? { ...base, extra: { ...base.extra, apiBaseUrl: process.env.SHOTS_API_URL } } : base;
  // The API's client gate: the key id this build was issued, and its secret. Set them in the build's environment (EAS secrets), never in the repo,
  // and leave APP_KEY_SECRET unset when building the website: a browser can read whatever it is given.
  const config = process.env.APP_KEY_ID
    ? { ...shots, extra: { ...shots.extra, appKeyId: process.env.APP_KEY_ID, ...(process.env.APP_KEY_SECRET ? { appKeySecret: process.env.APP_KEY_SECRET } : {}) } }
    : shots;
  const iosClientId = config.extra?.googleIosClientId;
  if (!iosClientId) return config;
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
