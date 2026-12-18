// Google's native plugin needs the iOS client id, so it is only added once one is set in app.json.
module.exports = ({ config }) => {
  const iosClientId = config.extra?.googleIosClientId;
  if (!iosClientId) return config;
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
