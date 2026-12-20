/** Whether the welcome screens have been shown on this phone. */
import * as SecureStore from 'expo-secure-store';

const KEY = 'immerzap_welcomed';

/** True once, the first time it is asked. */
export async function firstLaunch(): Promise<boolean> {
  if (await SecureStore.getItemAsync(KEY)) return false;
  await SecureStore.setItemAsync(KEY, '1');
  return true;
}
