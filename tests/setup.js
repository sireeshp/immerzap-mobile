/* Native modules that have no JavaScript of their own under Jest. */
const mockStore = new Map();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async k => mockStore.get(k) ?? null,
  setItemAsync: async (k, v) => { mockStore.set(k, v); },
  deleteItemAsync: async k => { mockStore.delete(k); },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('expo-device', () => ({ deviceName: 'Test phone', modelName: 'Test phone', isDevice: false }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: () => undefined,
  addNotificationResponseReceivedListener: () => ({ remove: () => undefined }),
  getLastNotificationResponse: () => null,
  getLastNotificationResponseAsync: async () => null,
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: true }),
  requestPermissionsAsync: async () => ({ granted: false }),
  getDevicePushTokenAsync: async () => ({ data: '' }),
  setNotificationChannelAsync: async () => undefined,
  AndroidImportance: {},
}));
jest.mock('expo-screen-orientation', () => ({
  lockAsync: jest.fn(async () => undefined),
  unlockAsync: jest.fn(async () => undefined),
  OrientationLock: { PORTRAIT_UP: 3 },
}));
// A phone with no motion sensors: the finger controls are what a test drives.
jest.mock('expo-sensors', () => {
  const absent = { isAvailableAsync: async () => false, requestPermissionsAsync: async () => ({ granted: false }), setUpdateInterval: () => undefined, addListener: () => ({ remove: () => undefined }) };
  return { Accelerometer: absent, DeviceMotion: absent };
});
require('react-native-gesture-handler/jestSetup');
