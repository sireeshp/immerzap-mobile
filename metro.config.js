// The website swaps phone-only packages for browser versions; phones are unchanged.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const WEB = {
  'expo-secure-store': 'src/web/secureStore.ts',
  'react-native-webview': 'src/web/WebView.tsx',
  'expo-file-system': 'src/web/fileSystem.ts',
};

config.resolver.resolveRequest = (context, name, platform) =>
  platform === 'web' && WEB[name]
    ? { type: 'sourceFile', filePath: path.join(__dirname, WEB[name]) }
    : context.resolveRequest(context, name, platform);

module.exports = config;
