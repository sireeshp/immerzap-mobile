// Google's native plugin needs the iOS client id, so it is only added once one is set in app.json.
module.exports = ({ config: base }) => {
  // The screenshot script points the app at a local API with this; nothing else sets it.
  const config = process.env.SHOTS_API_URL ? { ...base, extra: { ...base.extra, apiBaseUrl: process.env.SHOTS_API_URL } } : base;
  const iosClientId = config.extra?.googleIosClientId;
  if (!iosClientId) return config;
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
