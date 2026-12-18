/** Which API this build talks to. Development builds can switch between QA and live. */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

export const ENVIRONMENTS = {
  live: extra.apiBaseUrl ?? 'https://api.immerzap.com',
  qa: extra.qaApiBaseUrl ?? '',
} as const;

export type Environment = keyof typeof ENVIRONMENTS;

const KEY = 'immerzap_api_env';
let environment: Environment = 'live';

export async function loadEnvironment(): Promise<void> {
  if (!__DEV__) return;
  const saved = await SecureStore.getItemAsync(KEY).catch(() => null);
  if (saved === 'qa' && ENVIRONMENTS.qa) environment = 'qa';
}

export async function saveEnvironment(next: Environment): Promise<void> {
  if (!__DEV__) return;
  environment = next;
  await SecureStore.setItemAsync(KEY, next).catch(() => undefined);
}

export const getEnvironment = () => environment;
export const apiBase = (): string => ENVIRONMENTS[environment];
